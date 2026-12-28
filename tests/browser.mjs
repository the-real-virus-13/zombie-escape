// Plays the real game in headless Chromium. Scenarios run side by side.
// Usage: npm run test:browser   (screenshots go to tests/screenshots)
import assert from 'node:assert/strict';
import { exec } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { createServer, preview } from 'vite';

const shots = 'tests/screenshots';
mkdirSync(shots, { recursive: true });
const server = await createServer({ server: { port: 0, open: false }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// small: for scenarios that take no screenshots.
async function open(difficulty, small = false) {
  const viewport = small ? { width: 480, height: 640 } : { width: 1120, height: 630 };
  const page = await (await browser.newContext({ viewport })).newPage();
  await page.addInitScript(() => { window.__startFrozen = true; });
  const errors = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.game.world);
  await page.getByRole('button', { name: new RegExp(`^${difficulty}`, 'i') }).click();
  const shot = async (name) => {
    await page.evaluate(() => { __game.advance(1 / 60); __game.draw(); });
    await page.screenshot({ path: `${shots}/${name}.png` });
  };
  // Runs along the route with W held until distance s, or the run ends.
  const runTo = (s) => page.evaluate((target) => {
    const { game, keys, advance, face } = __game;
    keys.add('KeyW');
    let t = 0;
    while (game.state === 'playing' && game.world.player.s < target && t < 60) {
      advance(0.25, () => {
        face(game.world.player.s + 1);
        if (game.world.player.s >= target) keys.delete('KeyW');
      });
      t += 0.25;
    }
    keys.delete('KeyW');
    return { state: game.state, s: game.world.player.s, t };
  }, s);
  const get = () => page.evaluate(() => {
    const { game } = __game;
    const { horde, player, route, building } = game.world;
    return {
      state: game.state, s: player.s, y: player.pos.y, eta: horde.eta(player.s), hordeS: horde.s, locks: game.locks, time: game.time,
      doorS: route.doorS, length: route.length, answer: game.puzzle?.answers[0], doors: building.doors.map((d) => d.collider.active),
    };
  });
  const advance = (sec) => page.evaluate((n) => __game.advance(n), sec);
  return { page, errors, shot, runTo, get, advance };
}

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, expected ${b}`);

const scenarios = {
  // Locks every door by typing answers, and flies away.
  async escape() {
    const g = await open('easy');
    await g.shot('01-menu');
    await g.page.click('#play');
    await g.shot('02-start');
    await g.runTo(18);
    await g.shot('03-corridor');
    const { doorS, length } = await g.get();
    for (let i = 0; i < doorS.length; i++) {
      const r = await g.runTo(doorS[i] + 1.2);
      assert.equal(r.state, 'playing', `reached door ${i}`);
      if (i === 0) await g.shot('04-door-prompt');
      await g.page.keyboard.press('e');
      const before = await g.get();
      assert.equal(before.state, 'puzzle');
      assert.ok(before.doors[i], 'door is shut');
      if (i < 3) await g.shot(`05-puzzle-${i}`);
      const mid = await g.get();
      await g.page.keyboard.type(mid.answer);
      await g.page.keyboard.press('Enter');
      const after = await g.get();
      assert.equal(after.state, 'playing');
      near(after.eta - mid.eta, 20, 0.01, 'lock adds 20s');
      if (i === 1) {
        await g.runTo(doorS[i] + 5);
        await g.shot('06-stairs');
      }
    }
    await g.runTo(length - 24);
    await g.shot('07-terrace');
    await g.runTo(length - 8);
    await g.shot('08-chopper');
    await g.runTo(length + 5);
    const end = await g.get();
    assert.equal(end.state, 'won');
    await g.advance(3);
    await g.shot('09-lift-off');
    await g.advance(2);
    await g.shot('10-win');
    assert.ok(await g.page.getByText('You escaped').isVisible());
    assert.ok(await g.page.evaluate(() => JSON.parse(localStorage['zombie-escape-best']).easy > 0));
    await g.page.click('#again');
    assert.equal((await g.get()).state, 'playing');
    return [g, `won in ${end.time.toFixed(1)}s of game time`];
  },

  // Wrong answers, giving up, slowed clock, blocked door, pausing, zombies at the door.
  async doors() {
    const g = await open('normal');
    await g.page.click('#play');
    const { doorS } = await g.get();
    await g.runTo(doorS[0] + 1.2);
    await g.page.keyboard.press('e');
    const a = await g.get();
    await g.advance(8);
    const b = await g.get();
    near(a.eta - b.eta, 2, 0.02, 'horde clock runs at 25%');
    await g.page.keyboard.type('zzz');
    await g.page.keyboard.press('Enter');
    assert.ok(await g.page.isDisabled('#puzzle-input'), 'input blocked');
    await g.shot('13-wrong');
    await g.advance(2.05);
    assert.ok(await g.page.isEnabled('#puzzle-input'), 'input returns after 2s');
    await g.page.keyboard.press('Tab');
    const c = await g.get();
    assert.equal(c.state, 'playing');
    assert.equal(c.locks, 0);
    await g.advance(1);
    near(c.eta - (await g.get()).eta, 1, 0.01, 'full speed after giving up');
    // The shut door is solid.
    await g.page.evaluate(() => {
      __game.keys.add('KeyW');
      __game.advance(1, () => __game.face(__game.game.world.route.doorS[0] - 2));
      __game.keys.clear();
    });
    assert.ok((await g.get()).s > doorS[0] + 0.4, 'cannot walk back through a shut door');
    // Retry and lock, then watch the horde bang on it.
    await g.page.keyboard.press('e');
    await g.page.keyboard.type((await g.get()).answer);
    await g.page.keyboard.press('Enter');
    const locked = await g.get();
    assert.equal(locked.locks, 1);
    await g.runTo(doorS[0] + 2.2);
    const wait = (await g.get()).eta - 12;
    await g.advance(wait);
    await g.page.evaluate(() => { __game.face(__game.game.world.route.doorS[0] - 1); });
    await g.shot('14-zombies-at-door');
    near((await g.get()).hordeS, doorS[0] - 0.7, 0.01, 'horde held at door');
    // Pausing stops everything.
    await g.page.evaluate(() => window.dispatchEvent(new Event('blur')));
    const p = await g.get();
    assert.equal(p.state, 'paused');
    await g.advance(5);
    near((await g.get()).eta, p.eta, 1e-9, 'timer frozen while paused');
    await g.shot('15-paused');
    await g.page.click('#resume');
    // Run on, look back as they burst through.
    await g.runTo(doorS[0] + 16);
    await g.page.evaluate(() => {
      const { game, advance, face } = __game;
      while (game.world.horde.s < game.world.player.s - 6 && game.state === 'playing') advance(1 / 60);
      face(game.world.player.s - 4);
    });
    await g.shot('16-chased-on-stairs');
    return [g, 'ok'];
  },

  // Real clock and real key events: nothing driven by hand.
  async realtime() {
    const g = await open('normal', true);
    await g.page.click('#play');
    await g.page.evaluate(() => __game.freeze(false));
    await g.page.keyboard.down('w');
    await g.page.waitForFunction(() => __game.game.world.player.s > 5, null, { timeout: 40000 });
    await g.page.keyboard.up('w');
    const info = await g.page.evaluate(() => __game.info());
    await g.page.keyboard.press('Escape');
    assert.equal((await g.get()).state, 'paused');
    return [g, `${info.calls} draw calls, ${info.triangles} triangles`];
  },
};

// Never locks a door and must be caught, on every difficulty.
for (const d of ['easy', 'normal', 'hard']) {
  scenarios[`caught-${d}`] = async () => {
    const g = await open(d, d !== 'normal');
    await g.page.click('#play');
    assert.equal((await g.runTo(1e6)).state, 'lost');
    await g.advance(1);
    if (d === 'normal') await g.shot('11-caught');
    await g.advance(1);
    if (d === 'normal') await g.shot('12-lose');
    assert.ok(await g.page.getByText('They got you').isVisible());
    return [g, `caught after ${(await g.get()).time.toFixed(1)}s`];
  };
}

// The production build loads, starts, and has no test hook.
scenarios.production = async () => {
  // A separate process, because the dev server sets NODE_ENV here.
  await promisify(exec)('npm run build', { env: { ...process.env, NODE_ENV: 'production' } });
  const site = await preview({ preview: { port: 0, open: false }, logLevel: 'error' });
  const page = await (await browser.newContext({ viewport: { width: 480, height: 640 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // A slow model download must not swallow the first click.
  await page.route('**/zombie-*.glb', async (route) => {
    await new Promise((done) => setTimeout(done, 1000));
    await route.continue();
  });
  await page.goto(site.resolvedUrls.local[0]);
  assert.ok(await page.isDisabled('#play'), 'Run waits for the models');
  await page.click('#play');
  await page.waitForFunction(() => document.getElementById('clock').textContent >= '00:01');
  assert.ok(await page.locator('#timer').isVisible());
  assert.equal(await page.evaluate(() => typeof window.__game), 'undefined');
  await page.close();
  await site.close();
  return [{ errors }, 'loads and runs'];
};

let failed = false;
async function runScenario([name, run]) {
  const t = Date.now();
  try {
    const [g, note] = await run();
    assert.deepEqual(g.errors, [], 'no console errors');
    console.log(`PASS ${name} (${((Date.now() - t) / 1000).toFixed(0)}s): ${note}`);
  } catch (e) {
    failed = true;
    console.log(`FAIL ${name}: ${e.message}\n${e.stack.split('\n').filter((l) => l.includes('browser.mjs')).join('\n')}`);
  }
}
// Rendering is done on the CPU here, so more than three at once is slower.
const queue = Object.entries(scenarios);
await Promise.all([1, 2, 3].map(async () => {
  while (queue.length) await runScenario(queue.shift());
}));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
