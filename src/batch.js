import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { materials } from './textures.js';

const TILE = 4; // metres covered by one texture repeat

// Collects boxes and merges them into one mesh per material.
export class Batch {
  constructor() {
    this.parts = new Map();
  }

  push(material, geometry) {
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(geometry);
  }

  // Axis-aligned box by extents; x and z may be given in either order.
  box(material, xa, xb, y0, y1, za, zb, rotY = 0) {
    const [w, h, d] = [Math.abs(xb - xa), y1 - y0, Math.abs(zb - za)];
    const geo = new THREE.BoxGeometry(w, h, d);
    const tile = material === 'city' ? 32 : TILE;
    const [cx, cy, cz] = [(xa + xb) / 2, (y0 + y1) / 2, (za + zb) / 2];
    const { position: p, normal: n, uv } = geo.attributes;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i) + cx, p.getY(i) + cy, p.getZ(i) + cz];
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x / tile, z / tile);
      else uv.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? z : x) / tile, y / tile);
    }
    if (rotY) geo.rotateY(rotY);
    geo.translate(cx, cy, cz);
    this.push(material, geo);
  }

  // A thin beam between two points.
  beam(material, a, b, thick) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const geo = new THREE.BoxGeometry(thick, thick, from.distanceTo(to));
    const m = new THREE.Matrix4().lookAt(to, from, new THREE.Vector3(0, 1, 0));
    m.setPosition(from.add(to).multiplyScalar(0.5));
    this.push(material, geo.applyMatrix4(m));
  }

  build(group) {
    const mats = materials();
    for (const [name, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mats[name]);
      list.forEach((g) => g.dispose());
      mesh.castShadow = !['ceiling', 'lamp', 'blood', 'city'].includes(name);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}
