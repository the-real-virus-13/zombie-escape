// Building dimensions in metres. "u" runs along a floor in the direction of
// travel, so even floors have x = u and odd floors have x = L - u.
export const GEO = {
  H: 4, // floor to floor
  L: 40, // corridor length
  HALF: 1.6, // half corridor width
  DOOR_HALF: 0.8,
  DOOR_H: 2.5,
  LAND: 2.4, // landing depth
  RUN: 5, // horizontal length of one stair flight
  ROOF_HALF: 11,
  CHOPPER_U: 32.6,
  GOAL_U: 29.6,
};
GEO.WELL = GEO.LAND * 2 + GEO.RUN;

export const floorDir = (level) => (level % 2 === 0 ? 1 : -1);
export const toX = (level, u) => (level % 2 === 0 ? u : GEO.L - u);
export const toU = toX; // the mapping is its own inverse

export class Route {
  constructor(floors) {
    this.floors = floors;
    this.points = [];
    this.doorS = [];
    const { H, L, LAND, RUN } = GEO;
    let s = 0;
    const add = (level, u, z, y) => {
      const p = { x: toX(level, u), y, z, s: 0 };
      const prev = this.points.at(-1);
      if (prev) s += Math.hypot(p.x - prev.x, p.z - prev.z);
      p.s = s;
      this.points.push(p);
    };
    for (let i = 0; i < floors; i++) {
      const y = i * H;
      add(i, 0, 0, y);
      add(i, L, 0, y);
      this.doorS.push(s);
      add(i, L + 0.8, 0, y);
      add(i, L + 1.6, -0.8, y);
      add(i, L + LAND, -0.8, y);
      add(i, L + LAND + RUN, -0.8, y + H / 2);
      add(i, L + LAND + RUN + 1.2, -0.8, y + H / 2);
      add(i, L + LAND + RUN + 1.2, 0.8, y + H / 2);
      add(i, L + LAND + RUN, 0.8, y + H / 2);
      add(i, L + LAND, 0.8, y + H);
      add(i, L + 1.6, 0.8, y + H);
      add(i, L + 0.8, 0, y + H);
    }
    add(floors, 0, 0, floors * H);
    this.terraceS = s;
    add(floors, GEO.GOAL_U, 0, floors * H);
    this.length = s;
    this.floorLength = this.doorS[1] - this.doorS[0];
  }

  // Horde stops slightly before the door leaves.
  get doorStops() {
    return this.doorS.map((s) => s - 0.7);
  }

  pointAt(s, lateral = 0) {
    const pts = this.points;
    const c = Math.max(0, Math.min(this.length, s));
    let i = 0;
    while (i < pts.length - 2 && pts[i + 1].s <= c) i++;
    const a = pts[i];
    const b = pts[i + 1];
    const len = b.s - a.s;
    const t = (c - a.s) / len;
    const dx = (b.x - a.x) / len;
    const dz = (b.z - a.z) / len;
    return {
      x: a.x + (b.x - a.x) * t - dz * lateral,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t + dx * lateral,
      dx,
      dz,
    };
  }

  // Closest distance along the route, searching only near the last known one.
  project(pos, lastS) {
    let best = lastS;
    let bestD = Infinity;
    for (let i = 0; i < this.points.length - 1; i++) {
      const a = this.points[i];
      const b = this.points[i + 1];
      if (b.s < lastS - 6 || a.s > lastS + 6) continue;
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((pos.x - a.x) * vx + (pos.z - a.z) * vz) / (vx * vx + vz * vz)));
      const d =
        (pos.x - a.x - vx * t) ** 2 +
        (pos.z - a.z - vz * t) ** 2 +
        (pos.y - a.y - (b.y - a.y) * t) ** 2;
      if (d < bestD) {
        bestD = d;
        best = a.s + (b.s - a.s) * t;
      }
    }
    return best;
  }

  // Highest walkable surface at (x, z) that is not above y + a step.
  groundAt(x, z, y) {
    const { H, L, LAND, RUN } = GEO;
    let best = -Infinity;
    const offer = (h) => {
      if (h <= y + 0.7 && h > best) best = h;
    };
    if (x >= 0 && x <= L) {
      for (let i = 0; i <= this.floors; i++) offer(i * H);
    } else {
      for (let i = x > L ? 0 : 1; i < this.floors; i += 2) {
        const v = toU(i, x) - L;
        const base = i * H;
        if (v < LAND) {
          offer(base);
          offer(base + H);
        } else if (v > LAND + RUN) {
          offer(base + H / 2);
        } else {
          const t = (v - LAND) / RUN;
          offer(z < 0 ? base + (H / 2) * t : base + H - (H / 2) * t);
        }
      }
    }
    return best === -Infinity ? y : best;
  }
}
