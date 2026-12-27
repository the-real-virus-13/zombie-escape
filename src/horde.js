import { CATCH_DISTANCE, LOCK_HOLD } from './config.js';

// The horde is a single distance along the route. No rendering here.
export class Horde {
  // doorStops: distances at which the horde is stopped by each door.
  constructor({ speed, headStart, playerStart, doorStops }) {
    this.speed = speed;
    this.s = playerStart - CATCH_DISTANCE - headStart * speed;
    this.doors = doorStops.map((s) => ({ s, locked: false, hold: 0, passed: false }));
  }

  lock(index) {
    const door = this.doors[index];
    if (door.locked || door.passed) return false;
    door.locked = true;
    door.hold = LOCK_HOLD;
    return true;
  }

  // Index of the locked door the horde is currently banging on, or -1.
  get blockedAt() {
    return this.doors.findIndex((d) => !d.passed && d.locked && d.hold > 0 && this.s >= d.s);
  }

  // Seconds until the horde reaches a player standing at playerS.
  eta(playerS) {
    let time = Math.max(0, playerS - CATCH_DISTANCE - this.s) / this.speed;
    for (const d of this.doors) {
      if (!d.passed && d.locked && d.s < playerS) time += d.hold;
    }
    return time;
  }

  // Advances by dt horde-seconds; returns indexes of doors passed this step.
  update(dt, limit = Infinity) {
    const passed = [];
    let left = dt;
    while (left > 1e-9) {
      const index = this.doors.findIndex((d) => !d.passed);
      const door = this.doors[index];
      const target = Math.min(door ? door.s : Infinity, limit);
      const travel = Math.max(0, target - this.s) / this.speed;
      if (travel > left) {
        this.s += this.speed * left;
        break;
      }
      this.s = Math.max(this.s, target);
      left -= travel;
      if (!door || limit < door.s) break;
      if (door.hold > left) {
        door.hold -= left;
        break;
      }
      left -= door.hold;
      door.hold = 0;
      door.passed = true;
      passed.push(index);
    }
    return passed;
  }
}
