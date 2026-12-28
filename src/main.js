import * as THREE from 'three';
import { DIFFICULTIES, LOCK_HOLD, PUZZLE_TIME_SCALE, WRONG_ANSWER_DELAY } from './config.js';
import { Horde } from './horde.js';
import { GEO, Route, toU, toX } from './route.js';
import { checkAnswer, PuzzleDeck } from './puzzles.js';
import { Building } from './building.js';
import { Terrace } from './terrace.js';
import { createZombie } from './models/zombie.js';
import { Player } from './player.js';
import { GameAudio } from './audio.js';
import { settings, ui } from './ui.js';

const canvas = ui.$('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
const INSIDE = { sky: new THREE.Color(0x07090a), fog: 0.034, ambient: 0.9, moon: 0 };
const OUTSIDE = { sky: new THREE.Color(0x0b1322), fog: 0.005, ambient: 1.1, moon: 1.6 };
scene.background = INSIDE.sky.clone();
scene.fog = new THREE.FogExp2(INSIDE.sky.clone(), INSIDE.fog);
const camera = new THREE.PerspectiveCamera(76, 1, 0.08, 600);
scene.add(camera);

const ambient = new THREE.HemisphereLight(0xb9c4d6, 0x4a4036, INSIDE.ambient);
const moon = new THREE.DirectionalLight(0xaec4ff, 0);
moon.position.set(60, 90, -110);
scene.add(ambient, moon);
// A fixed pool of lights is moved to the lamps nearest the player.
const lampPool = Array.from({ length: 5 }, () => {
  const light = new THREE.PointLight(0xffdc9c, 0, 14, 1.7);
  scene.add(light);
  return light;
});
const torch = new THREE.SpotLight(0xfff4dc, 60, 32, 0.52, 0.6, 1.6);
torch.position.set(0.25, -0.2, 0);
torch.target.position.set(0, -0.1, -5);
torch.castShadow = true;
torch.shadow.mapSize.set(1024, 1024);
torch.shadow.camera.near = 0.3;
torch.shadow.bias = -0.0015;
camera.add(torch, torch.target);

const audio = new GameAudio();
const keys = new Set();
const game = { state: 'menu', world: null, time: 0, animTime: 0 };
const wait = (sec, fn) => game.timers.push({ left: sec, fn });

function buildWorld(name) {
  if (game.world) {
    scene.remove(game.world.root);
    game.world.root.traverse((o) => {
      // Zombie geometry is shared between runs and must survive.
      if (o.geometry && !o.userData.shared) o.geometry.dispose();
    });
  }
  const cfg = DIFFICULTIES[name];
  const route = new Route(cfg.floors);
  const building = new Building(cfg.floors);
  const terrace = new Terrace(building);
  const player = new Player(route, building.colliders);
  const horde = new Horde({
    speed: route.floorLength / cfg.hordeFloorTime,
    headStart: cfg.headStart,
    playerStart: player.s,
    doorStops: route.doorStops,
  });
  const root = new THREE.Group();
  root.add(building.group, terrace.group);
  const zombies = Array.from({ length: 12 }, (_, i) => {
    const z = createZombie(i);
    z.group.traverse((o) => (o.userData.shared = true));
    z.back = Math.floor(i / 3) * 0.95 + (i % 3) * 0.28;
    z.lateral = ((i % 3) - 1) * 0.8 + Math.sin(i * 5) * 0.2;
    root.add(z.group);
    return z;
  });
  scene.add(root);
  game.timers = [];
  Object.assign(game, {
    name, cfg, time: 0, locks: 0, puzzle: null, puzzleDoor: -1, blocked: false, nextBang: 0, ending: 0,
    deck: new PuzzleDeck(),
    world: { root, route, building, terrace, player, horde, zombies },
  });
  updateLights(1, true);
}

const floorOf = (s) => {
  const { route } = game.world;
  const i = route.doorS.findIndex((d) => s < d + GEO.WELL * 2);
  return s >= route.terraceS || i < 0 ? game.cfg.floors + 1 : i + 1;
};
const levelOf = (y) => Math.floor((y + 0.3) / GEO.H);

// ---------- state changes ----------
function lockPointer() {
  try {
    canvas.requestPointerLock()?.catch?.(() => {});
  } catch { /* drag to look still works */ }
}

function startRun() {
  audio.start();
  audio.setVolume(settings.volume);
  buildWorld(settings.difficulty);
  keys.clear();
  game.state = 'playing';
  ui.closePuzzle();
  ui.show('hud');
  ui.toast('RUN!', 'bad');
  document.activeElement?.blur();
  lockPointer();
}

function pause() {
  if (game.state === 'puzzle') abandonPuzzle();
  if (game.state !== 'playing') return;
  game.state = 'paused';
  keys.clear();
  ui.show('pause');
  document.exitPointerLock?.();
}

function resume() {
  game.state = 'playing';
  ui.show('hud');
  document.activeElement?.blur();
  lockPointer();
}

function toMenu() {
  game.state = 'menu';
  buildWorld(settings.difficulty);
  ui.closePuzzle();
  renderDifficulties();
  ui.show('menu');
}

// The door the player has just gone through and could still lock.
function doorInReach() {
  const { route, player, horde } = game.world;
  return route.doorS.findIndex((d, i) => {
    const past = player.s - d;
    return past > 0.5 && past < 3.6 && !horde.doors[i].locked && !horde.doors[i].passed;
  });
}

function useDoor() {
  const i = doorInReach();
  if (i < 0) return;
  const { building } = game.world;
  if (building.doors[i].target !== 0) audio.slam();
  building.closeDoor(i);
  const [lo, hi] = game.cfg.tiers;
  game.puzzle = game.deck.next(Math.round(lo + ((hi - lo) * i) / (game.cfg.floors - 1)));
  game.puzzleDoor = i;
  game.blocked = false;
  game.state = 'puzzle';
  keys.clear();
  ui.prompt('');
  ui.openPuzzle(game.puzzle);
}

function endPuzzle() {
  game.puzzle = null;
  game.blocked = false;
  game.state = 'playing';
  ui.closePuzzle();
}

function abandonPuzzle() {
  endPuzzle();
  ui.toast('Door shut, not locked', 'bad');
}

function submitAnswer(value) {
  if (game.state !== 'puzzle' || game.blocked || !value.trim()) return;
  if (checkAnswer(game.puzzle, value)) {
    game.world.horde.lock(game.puzzleDoor);
    game.world.building.lockDoor(game.puzzleDoor);
    game.locks++;
    audio.locked();
    endPuzzle();
    ui.toast(`Locked! +${LOCK_HOLD}s`, 'good');
    return;
  }
  audio.wrong();
  game.blocked = true;
  ui.puzzleWrong(true);
  const current = game.puzzle;
  wait(WRONG_ANSWER_DELAY, () => {
    if (game.puzzle !== current) return;
    game.blocked = false;
    ui.puzzleWrong(false);
  });
}

function finish(won) {
  if (game.state === 'puzzle') endPuzzle();
  game.state = won ? 'won' : 'lost';
  game.ending = 0;
  const { player, terrace } = game.world;
  const best = settings.best[game.name];
  const isBest = won && (!best || game.time < best);
  if (isBest) settings.set('best', { ...settings.best, [game.name]: game.time });
  if (won) audio.win();
  else audio.lose();
  ui.prompt('');
  game.flight = { from: camera.position.clone(), quat: camera.quaternion.clone(), chopperY: terrace.chopper.group.position.y };
  const summary = {
    won, isBest, time: game.time, floor: floorOf(player.s), floors: game.cfg.floors, locks: game.locks, difficulty: game.cfg.label,
  };
  wait(won ? 4 : 1.7, () => {
    document.exitPointerLock?.();
    ui.end(summary);
  });
}

// ---------- per-frame updates ----------
function updateHorde(dt) {
  const { horde, building, route, player } = game.world;
  // Once the run is over the horde may not run past its prey.
  const limit = game.state === 'lost' ? player.s - 1 : route.length - 3;
  for (const i of horde.update(dt, limit)) {
    const wasShut = building.doors[i].target === 0;
    building.burstDoor(i);
    if (wasShut) {
      audio.burst();
      if (game.state !== 'won') ui.toast('They broke through!', 'bad');
    }
  }
  const at = horde.blockedAt;
  if (at >= 0) {
    game.nextBang -= dt;
    if (game.nextBang <= 0) {
      game.nextBang = 0.35 + Math.random() * 0.5;
      building.doors[at].shake = 1;
      audio.bang(Math.max(0.06, 0.8 - (player.s - horde.s) / 90));
    }
  }
}

function updateZombies(dt, scale) {
  const { horde, zombies, route, player } = game.world;
  const at = horde.blockedAt;
  game.animTime += dt * scale;
  for (const z of zombies) {
    const s = horde.s - z.back;
    z.group.visible = s > 0.4 && Math.abs(route.pointAt(s).y - player.pos.y) < 9;
    if (!z.group.visible) continue;
    // Squeeze together at doorways and on the stairs.
    const near = route.doorS.reduce((d, x) => {
      const gap = s < x ? x - s : Math.max(0, s - x - GEO.WELL * 2 - 1.5);
      return Math.min(d, gap);
    }, s);
    const width = s > route.terraceS + 2 ? 1.6 : Math.min(1, 0.5 + Math.max(0, near - 1) * 0.2);
    const p = route.pointAt(s, z.lateral * width);
    const ahead = route.pointAt(s + 0.6, z.lateral * width);
    z.group.position.set(p.x, p.y, p.z);
    let yaw = Math.atan2(ahead.x - p.x, ahead.z - p.z);
    if (ahead.x === p.x && ahead.z === p.z) yaw = Math.atan2(p.dx, p.dz);
    if (game.state === 'lost') yaw = Math.atan2(player.pos.x - p.x, player.pos.z - p.z);
    const turn = Math.atan2(Math.sin(yaw - z.group.rotation.y), Math.cos(yaw - z.group.rotation.y));
    z.group.rotation.y += turn * Math.min(1, dt * 12);
    z.animate(game.animTime, dt, at >= 0 || game.state === 'lost');
  }
}

function updateLights(dt, snap = false) {
  const { building, player } = game.world;
  const eye = player.pos;
  const out = eye.y > game.cfg.floors * GEO.H - 0.3 && eye.x > 0 && eye.x < GEO.L;
  const goal = out ? OUTSIDE : INSIDE;
  const k = snap ? 1 : 1 - Math.exp(-3 * dt);
  scene.background.lerp(goal.sky, k);
  scene.fog.color.copy(scene.background);
  scene.fog.density += (goal.fog - scene.fog.density) * k;
  ambient.intensity += (goal.ambient - ambient.intensity) * k;
  moon.intensity += (goal.moon - moon.intensity) * k;

  const near = building.lamps
    .map((l) => ({ l, d: Math.hypot(l.x - eye.x, (l.y - eye.y - 2) * 2.5, l.z - eye.z) }))
    .sort((a, b) => a.d - b.d);
  const now = performance.now() / 1000;
  torch.intensity += ((game.state === 'lost' ? 7 : 60) - torch.intensity) * Math.min(1, dt * 6);
  lampPool.forEach((light, i) => {
    const { l, d } = near[i];
    light.position.set(l.x, l.y, l.z);
    // Slow, shallow flicker; deliberately never a strobe.
    const flicker = l.bad ? 0.55 + 0.3 * Math.sin(now * 2.1 + l.phase) * Math.sin(now * 1.3 + l.phase) : 1;
    // Fade by distance so lights do not pop when they change lamp.
    const fade = Math.max(0, Math.min(1, (near[lampPool.length].d - d) / 4));
    light.intensity = 13 * flicker * fade;
  });
}

function updatePrompt() {
  const { route, player, terrace, building } = game.world;
  if (doorInReach() >= 0) {
    return ui.prompt(`<kbd>E</kbd> ${building.doors[doorInReach()].target === 0 ? 'Try to lock the door again' : 'Shut and lock the door'} (+${LOCK_HOLD}s)`);
  }
  const next = route.doorS.findIndex((d) => player.s < d + 0.5 && player.s > d - 5);
  if (next === 0) return ui.prompt('Go through the door, then lock it behind you');
  if (terrace.group.visible && player.s > route.terraceS) return ui.prompt('Get to the chopper!');
  return ui.prompt('');
}

function endingCamera(dt) {
  const { player, terrace, building, horde, route } = game.world;
  game.ending += dt;
  const ease = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
  const look = new THREE.Object3D();
  if (game.state === 'won') {
    // Sit in the open cabin door and watch the roof fall away.
    const chopper = terrace.chopper.group;
    const lift = Math.max(0, game.ending - 1);
    chopper.position.y = game.flight.chopperY + Math.min(40, lift * lift * 0.9);
    const N = building.floors;
    const seat = new THREE.Vector3(toX(N, GEO.CHOPPER_U - 0.75), chopper.position.y + 1.75, 0);
    camera.position.lerpVectors(game.flight.from, seat, ease(game.ending));
    look.position.copy(camera.position);
    look.lookAt(look.position.clone().multiplyScalar(2).sub(new THREE.Vector3(toX(N, 14), terrace.y + 0.5, 0)));
  } else {
    const p = route.pointAt(horde.s);
    camera.position.y += (player.pos.y + 1.3 - camera.position.y) * Math.min(1, dt * 3);
    look.position.copy(camera.position);
    look.lookAt(look.position.clone().multiplyScalar(2).sub(new THREE.Vector3(p.x, p.y + 1.6, p.z)));
  }
  camera.quaternion.slerpQuaternions(game.flight.quat, look.quaternion, ease(game.ending * (game.state === 'won' ? 1 : 2.5)));
}

function step(dt) {
  const { route, building, terrace, player, horde } = game.world;
  const live = game.state === 'playing' || game.state === 'puzzle';
  const scale = game.state === 'puzzle' ? PUZZLE_TIME_SCALE : 1;
  let eta = Infinity;

  if (live) {
    game.time += dt;
    const on = (...codes) => codes.some((c) => keys.has(c));
    const forward = game.state === 'puzzle' ? 0 : on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    const right = game.state === 'puzzle' ? 0 : on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    if (player.update(dt, forward, right)) audio.step();
    player.applyTo(camera);
  }
  if (live || game.state === 'won' || game.state === 'lost') {
    updateHorde(dt * scale);
    for (const t of game.timers) t.left -= dt;
    const due = game.timers.filter((t) => t.left <= 0);
    game.timers = game.timers.filter((t) => t.left > 0);
    due.forEach((t) => t.fn());
  }
  if (live) {
    eta = horde.eta(player.s);
    ui.hud({
      eta,
      slowed: game.state === 'puzzle',
      blocked: horde.blockedAt >= 0,
      floor: floorOf(player.s),
      floors: game.cfg.floors,
      locks: game.locks,
      time: game.time,
      playerT: player.s / route.length,
      hordeT: Math.max(0, horde.s / route.length),
    });
    if (game.state === 'playing') updatePrompt();
    const onRoof = player.s > route.terraceS;
    const u = toU(building.floors, player.pos.x);
    if (onRoof && u > GEO.GOAL_U - 0.8 && Math.abs(player.pos.z) < 2.8) finish(true);
    else if (eta <= 0) finish(false);
  } else if (game.state === 'won' || game.state === 'lost') {
    endingCamera(dt);
  } else if (game.state === 'menu') {
    game.animTime += dt;
    const t = performance.now() / 1000;
    camera.position.set(9, 1.6, 0.4);
    camera.rotation.set(0, Math.PI / 2 + Math.sin(t * 0.25) * 0.06 + 0.12, 0, 'YXZ');
    game.world.zombies.forEach((z, i) => {
      z.group.visible = i < 7;
      z.group.position.set(5.6 - z.back * 1.5, 0, z.lateral * 1.1 + 0.1);
      z.group.rotation.y = Math.PI / 2;
      z.animate(game.animTime * 0.25, dt, false);
    });
  }

  if (game.state !== 'menu') updateZombies(dt, scale);
  const level = levelOf(player.pos.y);
  building.update(dt, level);
  terrace.update(dt, level, building.floors);
  updateLights(dt);
  const roofGap = Math.abs(building.floors * GEO.H - player.pos.y);
  audio.ambience(dt, {
    active: live,
    danger: live ? Math.max(0, Math.min(1, (18 - eta) / 16)) : 0,
    rotor: game.state === 'menu' ? 0 : Math.max(0, 1 - roofGap / 10) * (game.state === 'won' ? 1 : 0.7),
  });
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  if (game.state === 'puzzle') {
    if (e.code === 'Tab' || e.code === 'Escape') {
      e.preventDefault();
      abandonPuzzle();
    }
    return;
  }
  if (game.state !== 'playing') return;
  if (e.code === 'Escape') return pause();
  if (/^(Key[WASDE]|Arrow|Tab|Space)/.test(e.code) && !e.ctrlKey && !e.metaKey) e.preventDefault();
  if (e.code === 'KeyE' && !e.repeat) useDoor();
  else keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); pause(); });
document.addEventListener('visibilitychange', () => document.hidden && pause());
// Esc releases the mouse in the browser itself, so treat that as pausing.
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement) pause();
});
addEventListener('mousemove', (e) => {
  if (game.state !== 'playing') return;
  if (document.pointerLockElement || e.buttons) game.world.player.look(e.movementX, e.movementY, settings.sensitivity);
});
canvas.addEventListener('click', () => {
  if (game.state === 'playing' && !document.pointerLockElement) lockPointer();
});
ui.$('puzzle').addEventListener('submit', (e) => {
  e.preventDefault();
  submitAnswer(ui.$('puzzle-input').value);
});
// Disabled in index.html until the models have loaded.
Object.assign(ui.$('play'), { onclick: startRun, disabled: false, textContent: 'Run' });
ui.$('again').onclick = startRun;
ui.$('resume').onclick = resume;
ui.$('quit').onclick = toMenu;
ui.$('to-menu').onclick = toMenu;
for (const key of ['sensitivity', 'volume']) {
  ui.$(key).value = settings[key];
  ui.$(key).oninput = (e) => {
    settings.set(key, Number(e.target.value));
    if (key === 'volume') audio.setVolume(settings.volume);
  };
}

function renderDifficulties() {
  ui.$('difficulties').replaceChildren(
    ...Object.entries(DIFFICULTIES).map(([name, cfg]) => {
      const button = document.createElement('button');
      const best = settings.best[name];
      button.innerHTML = `${cfg.label}<small>${cfg.floors} floors${best ? `, best ${Math.floor(best / 60)}:${String(Math.floor(best % 60)).padStart(2, '0')}` : ''}</small>`;
      button.setAttribute('aria-pressed', String(name === settings.difficulty));
      button.onclick = () => {
        settings.set('difficulty', name);
        renderDifficulties();
      };
      return button;
    }),
  );
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

if (!DIFFICULTIES[settings.difficulty]) settings.difficulty = 'normal';
resize();
toMenu();
let last = performance.now();
let frozen = import.meta.env.DEV && !!window.__startFrozen; // tests drive the clock themselves
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (frozen) return;
  if (game.state !== 'paused') step(dt);
  renderer.render(scene, camera);
});

if (import.meta.env.DEV) {
  window.__game = {
    game,
    keys,
    freeze(on) { frozen = on; },
    // Runs game time without drawing; call draw() for a picture.
    advance(seconds, each) {
      for (let t = 0; t < seconds - 1e-6; t += 1 / 60) {
        each?.();
        if (game.state !== 'paused') step(1 / 60);
      }
    },
    face(s) {
      const { player, route } = game.world;
      const p = route.pointAt(s);
      player.yaw = Math.atan2(-(p.x - player.pos.x), -(p.z - player.pos.z));
    },
    draw: () => renderer.render(scene, camera),
    info: () => renderer.info.render,
  };
}
