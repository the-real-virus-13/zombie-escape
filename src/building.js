import * as THREE from 'three';
import { Batch } from './batch.js';
import { GEO, floorDir, toX } from './route.js';
import { materials, rand, sign } from './textures.js';

const { H, L, HALF, DOOR_HALF, DOOR_H, LAND, RUN, WELL } = GEO;
const CEIL = H - 0.3;
const STEPS = 12;

export class Building {
  constructor(floors) {
    this.floors = floors;
    this.group = new THREE.Group();
    this.levels = [];
    this.colliders = [];
    this.lamps = [];
    this.doors = [];
    for (let i = 0; i < floors; i++) this.buildLevel(i);
  }

  // Box collider given in floor coordinates (u along travel).
  block(level, ua, ub, y0, y1, za, zb) {
    const [xa, xb] = [toX(level, ua), toX(level, ub)];
    this.colliders.push({
      x0: Math.min(xa, xb), x1: Math.max(xa, xb), y0, y1, z0: Math.min(za, zb), z1: Math.max(za, zb), active: true,
    });
    return this.colliders.at(-1);
  }

  // Wall across the corridor with a doorway in the middle.
  doorway(batch, level, u, y0) {
    const solid = (za, zb, ya, yb) => {
      batch.box('wall', toX(level, u - 0.1), toX(level, u + 0.1), ya, yb, za, zb);
      this.block(level, u - 0.1, u + 0.1, ya, yb, za, zb);
    };
    solid(-HALF, -DOOR_HALF, y0, y0 + H);
    solid(DOOR_HALF, HALF, y0, y0 + H);
    solid(-DOOR_HALF, DOOR_HALF, y0 + DOOR_H, y0 + H);
  }

  addSign(group, text, level, u, y, faceTravel, options) {
    const tex = sign(text, options);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.34),
      new THREE.MeshBasicMaterial({ map: tex, color: 0xb0b0b0 }),
    );
    mesh.position.set(toX(level, u), y, 0);
    mesh.rotation.y = (floorDir(level) * (faceTravel ? 1 : -1) * Math.PI) / 2;
    group.add(mesh);
  }

  buildLevel(i) {
    const group = new THREE.Group();
    const b = new Batch();
    const y = i * H;
    const X = (u) => toX(i, u);
    const box = (m, ua, ub, y0, y1, za, zb, r) => b.box(m, X(ua), X(ub), y0, y1, za, zb, r);

    // Corridor shell
    box('floor', -0.1, L + 0.1, y - 0.2, y, -HALF, HALF);
    box('ceiling', 0, L, y + CEIL, y + CEIL + 0.1, -HALF, HALF);
    for (const side of [-1, 1]) {
      box('wall', -0.1, L + 0.1, y, y + H, side * HALF, side * (HALF + 0.2));
      this.block(i, -0.1, L + 0.1, y, y + H, side * HALF, side * (HALF + 0.2));
    }
    if (i === 0) {
      box('wall', -0.2, 0, y, y + H, -HALF, HALF);
      this.block(0, -0.2, 0, y, y + H, -HALF, HALF);
      box('dark', 0, 0.04, y, y + 2.4, -1, 1);
      for (const [h, tilt] of [[0.6, 0.15], [1.2, -0.2], [1.8, 0.1]]) {
        b.beam('wood', [0.08, y + h - tilt, -1.25], [0.08, y + h + tilt, 1.25], 0.14);
      }
    } else {
      this.doorway(b, i, 0, y);
    }
    this.doorway(b, i, L, y);

    // Pipes, apartment doors, lamps
    b.beam('metal', [X(0.2), y + CEIL - 0.15, -1.35], [X(L - 0.2), y + CEIL - 0.15, -1.35], 0.12);
    b.beam('rail', [X(0.2), y + CEIL - 0.32, -1.42], [X(L - 0.2), y + CEIL - 0.32, -1.42], 0.07);
    for (let u = 5; u < L - 2; u += 7) {
      for (const side of [-1, 1]) {
        const c = u + (side > 0 ? 2.6 : 0);
        const z = side * HALF;
        box('dark', c - 0.6, c + 0.6, y, y + 2.3, z, z - side * 0.04);
        box('wood', c - 0.5, c + 0.5, y, y + 2.2, z, z - side * 0.07);
        box('brass', c + 0.34, c + 0.42, y + 1, y + 1.1, z - side * 0.07, z - side * 0.14);
        if (rand() < 0.3) {
          for (const h of [0.8, 1.5]) {
            b.beam('card', [X(c - 0.7), y + h, z - side * 0.1], [X(c + 0.7), y + h + 0.3, z - side * 0.1], 0.13);
          }
        }
      }
    }
    for (let u = 4; u < L; u += 8) {
      box('lamp', u - 0.6, u + 0.6, y + CEIL - 0.07, y + CEIL - 0.01, -0.14, 0.14);
      this.lamps.push({ x: X(u), y: y + CEIL - 0.35, z: 0, phase: rand() * 20, bad: rand() < 0.35 });
    }

    // Debris hugs one wall so there is always at least 1.8m to run through.
    [9, 19, 29].forEach((base, n) => {
      const u = base + rand() * 4;
      const side = (i + n) % 2 ? 1 : -1;
      const kind = Math.floor(rand() * 3);
      const wide = 0.75 + rand() * 0.55;
      const edge = side * HALF;
      if (kind === 0) {
        box('card', u, u + 0.8, y, y + 0.7, edge, edge - side * wide);
        box('card', u + 0.1, u + 0.65, y + 0.7, y + 1.2, edge - side * 0.1, edge - side * 0.65);
      } else if (kind === 1) {
        box('metal', u, u + 1.7, y, y + 0.55, edge - side * 0.05, edge - side * wide);
        box('dark', u + 0.1, u + 1.6, y + 0.55, y + 0.57, edge - side * 0.1, edge - side * (wide - 0.05));
      } else {
        box('wood', u, u + 1.1, y + 0.65, y + 0.72, edge, edge - side * wide);
        for (const lu of [0.04, 1]) box('wood', u + lu, u + lu + 0.06, y, y + 0.65, edge - side * 0.05, edge - side * wide);
      }
      this.block(i, u, u + (kind === 1 ? 1.7 : kind ? 1.1 : 0.8), y, y + 1.3, edge, edge - side * wide);
      box('blood', u + 3, u + 4.2, y + 0.004, y + 0.008, side * 0.1, side * 0.9, rand());
    });

    this.buildStairs(b, box, i, y);
    b.build(group);

    this.addSign(group, `FLOOR ${i + 1}`, i, 0.12, y + 2.95, true, { bg: '#1c1c1c', fg: '#e8d9a0', size: 46 });
    this.addSign(group, i === this.floors - 1 ? 'ROOF ↑' : 'EXIT ↑', i, L - 0.12, y + 2.95, false);
    this.buildDoor(group, i, y);
    this.group.add(group);
    this.levels.push(group);
  }

  buildStairs(b, box, i, y) {
    const top = y + 2 * H;
    const a = L + LAND;
    const e = a + RUN;
    const end = L + WELL;
    const X = (u) => toX(i, u);
    box('concrete', L, a, y - 0.2, y, -HALF, HALF);
    box('concrete', L, a, y + H - 0.2, y + H, -HALF, HALF); // upper landing
    box('concrete', e, end, y - 0.2, y + H / 2, -HALF, HALF); // half landing
    box('ceiling', L, end, top - 0.3, top - 0.2, -HALF, HALF);
    for (const side of [-1, 1]) {
      box('wall', L, end, y, top, side * HALF, side * (HALF + 0.2));
      this.block(i, L, end + 0.2, y, top, side * HALF, side * (HALF + 0.2));
    }
    box('wall', end, end + 0.2, y, top, -HALF - 0.2, HALF + 0.2);
    this.block(i, end, end + 0.2, y, top, -HALF, HALF);

    const run = RUN / STEPS;
    const rise = H / 2 / STEPS;
    for (let n = 0; n < STEPS; n++) {
      const h1 = y + rise * (n + 1);
      box('concrete', a + n * run, a + (n + 1) * run, y - 0.2, h1, -HALF, -0.04);
      box('yellow', a + n * run, a + n * run + 0.05, h1, h1 + 0.006, -HALF, -0.04);
      const h2 = y + H / 2 + rise * (n + 1);
      box('concrete', e - n * run, e - (n + 1) * run, y - 0.2, h2, 0.04, HALF);
      box('yellow', e - n * run, e - n * run - 0.05, h2, h2 + 0.006, 0.04, HALF);
    }
    // Railing beside the upper flight, then across the upper landing.
    const upper = (u) => y + H - ((u - a) / RUN) * (H / 2);
    for (let n = 0; n <= 8; n++) {
      const u = a + (RUN * n) / 8;
      b.beam('rail', [X(u), upper(u), 0.02], [X(u), upper(u) + 1, 0.021], 0.04);
      const z = (-HALF * n) / 8;
      b.beam('rail', [X(a), y + H, z], [X(a), y + H + 1, z + 0.001], 0.04);
    }
    b.beam('rail', [X(a), y + H + 1, 0.02], [X(e), y + H / 2 + 1, 0.02], 0.08);
    b.beam('rail', [X(a), y + H + 1, 0], [X(a), y + H + 1, -HALF], 0.08);
    this.block(i, a, e, y, top, -0.06, 0.06);
    this.block(i, a - 0.05, a + 0.05, y + H, y + H + 1.3, -HALF, 0);
    this.block(i, a, a + 2, y, y + 2.2, 0.06, HALF);

    box('lamp', end - 0.08, end - 0.02, y + H + 0.4, y + H + 0.6, -0.5, 0.5);
    this.lamps.push({ x: X(end - 0.6), y: y + H + 0.4, z: 0, phase: rand() * 20, bad: false });
    box('lamp', L + 0.8, L + 1.6, y + H - 0.26, y + H - 0.2, -0.12, 0.12);
    this.lamps.push({ x: X(L + 1.2), y: y + H - 0.55, z: 0, phase: rand() * 20, bad: false });
  }

  buildDoor(group, i, y) {
    const mats = materials();
    const door = { level: i, leaves: [], open: 1, target: 1, speed: 6, shake: 0 };
    const w = DOOR_HALF - 0.01;
    for (const side of [-1, 1]) {
      // Hinged at the frame; the window is a real gap so the horde stays visible.
      const b = new Batch();
      const inner = -side * w;
      const part = (m, z0, z1, y0, y1, t = 0.03) => b.box(m, -t, t, y0, y1, z0 * inner, z1 * inner);
      part('door', 0, 1, 0.01, 1.25);
      part('door', 0, 1, 1.95, DOOR_H - 0.02);
      part('door', 0, 0.28, 1.25, 1.95);
      part('door', 0.72, 1, 1.25, 1.95);
      part('metal', 0.1, 0.92, 0.98, 1.06, 0.07);
      const leaf = b.build(new THREE.Group());
      leaf.position.set(toX(i, L + 0.14), y, side * DOOR_HALF);
      group.add(leaf);
      door.leaves.push({ mesh: leaf, side });
    }
    const lock = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 1.3), mats.metal);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.22), mats.brass);
    body.position.y = -0.14;
    lock.add(bar, body);
    lock.position.set(toX(i, L + 0.27), y + 1.12, 0);
    lock.visible = false;
    group.add(lock);
    door.lock = lock;
    door.collider = this.block(i, L - 0.1, L + 0.22, y, y + H, -DOOR_HALF, DOOR_HALF);
    door.collider.active = false;
    this.doors.push(door);
    this.poseDoor(door);
  }

  closeDoor(i) {
    Object.assign(this.doors[i], { target: 0, speed: 7 });
    this.doors[i].collider.active = true;
  }

  lockDoor(i) {
    this.doors[i].lock.visible = true;
  }

  burstDoor(i) {
    const d = this.doors[i];
    d.lock.visible = false;
    d.collider.active = false;
    Object.assign(d, { target: 1, speed: 14, shake: 0 });
  }

  poseDoor(d) {
    const jolt = d.shake > 0 ? Math.sin(d.shake * 60) * 0.05 * d.shake : 0;
    for (const { mesh, side } of d.leaves) {
      mesh.rotation.y = side * floorDir(d.level) * -1 * (d.open * 3.05 + Math.abs(jolt));
    }
  }

  update(dt, viewerLevel) {
    this.levels.forEach((g, i) => (g.visible = i >= viewerLevel - 2 && i <= viewerLevel + 1));
    for (const d of this.doors) {
      if (d.open === d.target && d.shake <= 0) continue;
      const step = d.speed * dt;
      d.open += Math.max(-step, Math.min(step, d.target - d.open));
      d.shake = Math.max(0, d.shake - dt * 2.5);
      this.poseDoor(d);
    }
  }
}
