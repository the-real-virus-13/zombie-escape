import * as THREE from 'three';
import { Batch } from './batch.js';
import { GEO, toX } from './route.js';
import { rand } from './textures.js';
import { createChopper } from './models/chopper.js';

const { H, L, HALF, ROOF_HALF: R, CHOPPER_U } = GEO;

export class Terrace {
  // Adds its colliders to the building's list.
  constructor(building) {
    const N = building.floors;
    const y = N * H;
    const b = new Batch();
    const X = (u) => toX(N, u);
    const solid = (m, ua, ub, y0, y1, za, zb) => {
      b.box(m, X(ua), X(ub), y + y0, y + y1, za, zb);
      building.block(N, ua, ub, y + y0, y + y1, za, zb);
    };
    this.group = new THREE.Group();
    this.y = y;

    b.box('roof', 0, L, y - 0.2, y, -R, R);
    building.doorway(b, N, 0, y);
    for (const s of [-1, 1]) {
      solid('concrete', -0.3, L + 0.3, 0, 1.15, s * R, s * (R + 0.3));
      solid('concrete', -0.3, 0, 0, 1.15, s * (HALF + 0.2), s * R);
      // Body of the building, seen when looking over the edge.
      b.box('concrete', 0, L, y - 40, y - 0.21, s * (R - 0.1), s * R);
    }
    solid('concrete', L, L + 0.3, 0, 1.15, -R, R);

    // Rooftop clutter; the straight line to the chopper stays clear.
    solid('metal', 6, 8.4, 0, 1.5, 3, 5);
    solid('metal', 10, 12, 0, 1.2, -5.5, -3.5);
    solid('metal', 18, 20.5, 0, 1.6, 4, 6.5);
    solid('card', 14, 15, 0, 0.9, -2.9, -1.9);
    solid('concrete', 3, 6, 0, 3, -9.5, -6.5);
    for (const [u, z] of [[7.2, 4], [11, -4.5], [19.2, 5.2]]) {
      b.box('dark', X(u - 0.6), X(u + 0.6), y + 1.2, y + 1.66, z - 0.6, z + 0.6);
    }
    for (const u of [3.2, 5.8]) for (const z of [-9.3, -6.7]) b.beam('metal', [X(u), y + 3, z], [X(u), y + 4, z + 0.001], 0.12);
    const tank = new THREE.CylinderGeometry(1.6, 1.6, 2.4, 14);
    tank.translate(X(4.5), y + 5.2, -8);
    b.push('wood', tank);
    b.beam('metal', [X(22), y, -8], [X(22), y + 6, -8.001], 0.08);
    b.beam('metal', [X(22), y + 5, -9], [X(22), y + 5, -7], 0.05);

    // Helipad
    const ring = new THREE.RingGeometry(4.6, 5, 40).rotateX(-Math.PI / 2);
    ring.translate(X(CHOPPER_U), y + 0.012, 0);
    b.push('yellow', ring);
    for (const s of [-1, 1]) b.box('yellow', X(CHOPPER_U + s - 0.2), X(CHOPPER_U + s + 0.2), y + 0.005, y + 0.013, -2, 2);
    b.box('yellow', X(CHOPPER_U - 1), X(CHOPPER_U + 1), y + 0.005, y + 0.013, -0.2, 0.2);
    b.build(this.group);
    building.block(N, CHOPPER_U - 1.1, CHOPPER_U + 1.1, y, y + 3, -3, 6);

    this.chopper = createChopper();
    this.chopper.group.position.set(X(CHOPPER_U), y, 0);
    this.chopper.group.rotation.y = Math.PI / 2;
    this.group.add(this.chopper.group);
    this.buildSky(y);
  }

  buildSky(y) {
    const b = new Batch();
    for (let i = 0; i < 90; i++) {
      const angle = (i / 90) * Math.PI * 2 + rand() * 0.05;
      const dist = 60 + rand() * 130;
      const [w, d] = [10 + rand() * 14, 10 + rand() * 14];
      const [x, z] = [L / 2 + Math.cos(angle) * dist, Math.sin(angle) * dist];
      b.box('city', x - w / 2, x + w / 2, y - 60, y - 18 + rand() * 42, z - d / 2, z + d / 2);
    }
    b.build(this.group);
    const pos = [];
    for (let i = 0; i < 900; i++) {
      const [a, e] = [rand() * Math.PI * 2, 0.12 + rand() * 1.4];
      pos.push(L / 2 + 380 * Math.cos(a) * Math.cos(e), y + 380 * Math.sin(e), 380 * Math.sin(a) * Math.cos(e));
    }
    const stars = new THREE.BufferGeometry();
    stars.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.group.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xaebfe0, size: 1.6, sizeAttenuation: false, fog: false })));
    const moon = new THREE.Mesh(new THREE.CircleGeometry(16, 40), new THREE.MeshBasicMaterial({ color: 0xe9e4cf, fog: false }));
    moon.position.set(L / 2 + 140, y + 130, -270);
    moon.lookAt(L / 2, y, 0);
    this.group.add(moon);
  }

  update(dt, viewerLevel, floors) {
    this.group.visible = viewerLevel >= floors - 1;
    if (this.group.visible) this.chopper.update(dt);
  }
}
