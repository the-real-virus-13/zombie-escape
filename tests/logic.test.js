import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, LOCK_HOLD, PLAYER_SPEED, PUZZLE_TIME_SCALE } from '../src/config.js';
import { Horde } from '../src/horde.js';
import { GEO, Route } from '../src/route.js';
import { checkAnswer, normalize, PuzzleDeck, RIDDLES } from '../src/puzzles.js';

const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const horde = () => new Horde({ speed: 10, headStart: 5, playerStart: 1, doorStops: [40, 100] });

describe('horde', () => {
  it('starts with exactly the head start', () => expect(horde().eta(1)).toBeCloseTo(5));

  it('is delayed exactly 20s by a locked door and 0s by an unlocked one', () => {
    const time = (lock) => {
      const h = horde();
      if (lock) h.lock(0);
      let t = 0;
      while (h.eta(90) > 1e-6) {
        h.update(0.01);
        t += 0.01;
      }
      return t;
    };
    expect(time(true) - time(false)).toBeCloseTo(LOCK_HOLD, 1);
    expect(time(false)).toBeCloseTo(5 + 89 / 10, 1);
  });

  it('predicts its own catch time', () => {
    const h = horde();
    h.lock(0);
    h.lock(1);
    const eta = h.eta(150);
    h.update(eta - 0.01);
    expect(h.eta(150)).toBeCloseTo(0.01);
    h.update(0.01);
    expect(h.eta(150)).toBeCloseTo(0);
  });

  it('gives the same result for one big step and many small ones', () => {
    const [a, b] = [horde(), horde()];
    a.lock(0);
    b.lock(0);
    a.update(33);
    for (let i = 0; i < 3300; i++) b.update(0.01);
    expect(a.s).toBeCloseTo(b.s, 3);
  });

  it('reports passed doors once and cannot be locked afterwards', () => {
    const h = horde();
    expect(h.update(30)).toEqual([0, 1]);
    expect(h.update(1)).toEqual([]);
    expect(h.lock(0)).toBe(false);
  });
});

describe('route', () => {
  const route = new Route(6);
  it('has walkable ground under every point', () => {
    for (let s = 0; s < route.length; s += 0.25) {
      const p = route.pointAt(s);
      expect(Math.abs(route.groundAt(p.x, p.z, p.y) - p.y)).toBeLessThan(0.05);
    }
  });
  it('projects points back to their own distance', () => {
    for (let s = 1; s < route.length; s += 0.5) {
      expect(Math.abs(route.project(route.pointAt(s), s - 0.3) - s)).toBeLessThan(0.05);
    }
  });
  it('keeps floors close to 60m and climbs to the roof', () => {
    expect(Math.abs(route.floorLength - 60)).toBeLessThan(2);
    expect(route.pointAt(route.length).y).toBe(6 * GEO.H);
  });
});

describe('puzzles', () => {
  it('accepts correct answers, rejects wrong ones, and never repeats in a run', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const deck = new PuzzleDeck(seeded(seed));
      const seen = new Set();
      for (let i = 0; i < 12; i++) {
        const p = deck.next(1 + (seed % 3));
        expect(seen.has(p.question)).toBe(false);
        seen.add(p.question);
        for (const a of p.answers) expect(checkAnswer(p, a)).toBe(true);
        for (const w of ['', 'zzz', '99999', 'NaN', 'undefined']) expect(checkAnswer(p, w)).toBe(false);
        expect(p.answers[0]).toMatch(p.numeric ? /^-?\d+$/ : /^[a-z ]+$/);
      }
    }
  });

  // Solves shown equations independently of the generator.
  it('has equations that are true for the given answer', () => {
    const deck = new PuzzleDeck(seeded(7));
    for (let i = 0; i < 600; i++) {
      const p = deck.make('maths', 1 + (i % 3));
      const js = p.question
        .replace(/x²/g, 'x*x').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
        .replace(/(\d)(x|\()/g, '$1*$2').replace('?', p.answers[0]).replace('=', '===');
      expect(new Function('x', `return ${js}`)(Number(p.answers[0])), p.question).toBe(true);
    }
  });

  it('ignores case, articles, plurals and punctuation in riddles', () => {
    const p = { answers: ['shadow'], numeric: false };
    for (const a of ['Shadow', 'a shadow', 'My shadow!', 'The  Shadows']) expect(checkAnswer(p, a)).toBe(true);
    expect(checkAnswer(p, 'shade')).toBe(false);
    expect(normalize("It's a map")).toBe('map');
  });

  it('has 40 riddles with unique questions', () => {
    expect(new Set(RIDDLES.map((r) => r[1])).size).toBe(40);
  });
});

// Runs a player who locks the first `locks` doors, taking `solve` seconds each.
function simulate(cfg, locks, solve) {
  const route = new Route(cfg.floors);
  const h = new Horde({
    speed: route.floorLength / cfg.hordeFloorTime, headStart: cfg.headStart, playerStart: 1, doorStops: route.doorStops,
  });
  let s = 1;
  const go = (to) => {
    while (s < to) {
      s = Math.min(to, s + PLAYER_SPEED * 0.05);
      h.update(0.05);
      if (h.eta(s) <= 0) return false;
    }
    return true;
  };
  for (let i = 0; i < cfg.floors; i++) {
    if (!go(route.doorS[i] + 1)) return false;
    if (i < locks) {
      h.update(solve * PUZZLE_TIME_SCALE);
      if (h.eta(s) <= 0) return false;
      h.lock(i);
    }
  }
  return go(route.length);
}

describe('balance', () => {
  for (const [name, cfg] of Object.entries(DIFFICULTIES)) {
    it(`${name}: running without locking loses, but 10s, 20s and 40s solvers can win`, () => {
      const need = (solve) => Array.from({ length: cfg.floors + 1 }, (_, k) => k).find((k) => simulate(cfg, k, solve));
      const result = { 10: need(10), 20: need(20), 40: need(40) };
      console.log(name, 'locks needed by solve time', result, 'of', cfg.floors);
      expect(simulate(cfg, 0, 0)).toBe(false);
      for (const k of Object.values(result)) expect(k).toBeGreaterThan(0);
    });
    it(`${name}: first door leaves at least 40s to solve`, () => {
      const route = new Route(cfg.floors);
      const speed = route.floorLength / cfg.hordeFloorTime;
      const h = new Horde({ speed, headStart: cfg.headStart, playerStart: 1, doorStops: route.doorStops });
      const doorPos = route.doorS[0] + 1;
      h.update((doorPos - 1) / PLAYER_SPEED);
      expect(h.eta(doorPos) / PUZZLE_TIME_SCALE).toBeGreaterThan(40);
    });
  }
});
