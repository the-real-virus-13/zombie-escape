import { EYE_HEIGHT, PLAYER_RADIUS as R, PLAYER_SPEED } from './config.js';

export class Player {
  constructor(route, colliders) {
    this.route = route;
    this.colliders = colliders;
    this.pos = { x: 1, y: 0, z: 0 };
    this.s = 1;
    this.yaw = -Math.PI / 2; // facing +x
    this.pitch = 0;
    this.velX = 0;
    this.velZ = 0;
    this.eyeY = 0;
    this.stride = 0;
    this.moving = 0;
  }

  look(dx, dy, sensitivity) {
    this.yaw -= dx * 0.0022 * sensitivity;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * 0.0022 * sensitivity));
  }

  // forward/right are -1..1. Returns true when a footstep lands.
  update(dt, forward, right) {
    const len = Math.hypot(forward, right) || 1;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const wishX = ((-sin * forward + cos * right) / len) * PLAYER_SPEED;
    const wishZ = ((-cos * forward - sin * right) / len) * PLAYER_SPEED;
    const k = 1 - Math.exp(-14 * dt);
    this.velX += (wishX - this.velX) * k;
    this.velZ += (wishZ - this.velZ) * k;

    const before = { x: this.pos.x, z: this.pos.z };
    // Small sub-steps so a slow frame can never tunnel through a wall.
    const steps = Math.max(1, Math.ceil((Math.hypot(this.velX, this.velZ) * dt) / 0.12));
    for (let i = 0; i < steps; i++) {
      this.pos.x += (this.velX * dt) / steps;
      this.pos.z += (this.velZ * dt) / steps;
      this.collide();
      this.pos.y = this.route.groundAt(this.pos.x, this.pos.z, this.pos.y);
    }
    this.s = this.route.project(this.pos, this.s);
    this.eyeY += (this.pos.y - this.eyeY) * (1 - Math.exp(-18 * dt));

    const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z);
    this.moving += (Math.min(1, moved / (dt * PLAYER_SPEED + 1e-6)) - this.moving) * Math.min(1, dt * 10);
    const last = Math.floor(this.stride);
    this.stride += moved / 2;
    return Math.floor(this.stride) !== last;
  }

  collide() {
    const p = this.pos;
    for (const c of this.colliders) {
      if (!c.active || c.y1 < p.y + 0.2 || c.y0 > p.y + 1.6) continue;
      const nx = Math.max(c.x0, Math.min(c.x1, p.x));
      const nz = Math.max(c.z0, Math.min(c.z1, p.z));
      const dx = p.x - nx;
      const dz = p.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-9) {
        const push = R / Math.sqrt(d2);
        p.x = nx + dx * push;
        p.z = nz + dz * push;
      } else {
        const exits = [
          [p.x - c.x0 + R, -1, 0], [c.x1 - p.x + R, 1, 0], [p.z - c.z0 + R, 0, -1], [c.z1 - p.z + R, 0, 1],
        ].sort((a, b) => a[0] - b[0]);
        p.x += exits[0][0] * exits[0][1];
        p.z += exits[0][0] * exits[0][2];
      }
    }
  }

  applyTo(camera) {
    const bob = Math.sin(this.stride * Math.PI * 2 - Math.PI / 2) * 0.035 * this.moving;
    const sway = Math.sin(this.stride * Math.PI) * 0.03 * this.moving;
    camera.position.set(
      this.pos.x + Math.cos(this.yaw) * sway,
      this.eyeY + EYE_HEIGHT + bob,
      this.pos.z - Math.sin(this.yaw) * sway,
    );
    camera.rotation.set(this.pitch, this.yaw, -sway * 0.12, 'YXZ');
  }
}
