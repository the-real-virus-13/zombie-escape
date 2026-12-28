import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import url from '../assets/chopper.glb?url';

// Made by tools/blender/chopper.py. Loaded once, before the game starts.
const { scene: model } = await new GLTFLoader().loadAsync(url);
model.traverse((o) => {
  if (!o.isMesh) return;
  o.castShadow = !o.material.transparent;
  o.userData.shared = true; // geometry is reused by every run
});

// Nose points along +x; skids rest on y = 0. Both side doors are open.
export function createChopper() {
  const group = new THREE.Group();
  const body = model.clone();
  const rotor = body.getObjectByName('Rotor');
  const tail = body.getObjectByName('Tail');
  group.add(body);

  // Lights and rotor blur are effects, so they stay in code.
  const add = (geo, options, x, y, z, parent = group) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(options));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const faint = { transparent: true, side: THREE.DoubleSide, depthWrite: false };
  const disc = add(new THREE.CircleGeometry(4.8, 40), { ...faint, color: 0x9aa4b0, opacity: 0.1 }, 0, 0.12, 0, rotor);
  disc.rotation.x = -Math.PI / 2;

  // Cabin glow, beacon and a visible searchlight beam from each side
  add(new THREE.BoxGeometry(0.8, 0.05, 0.3), { color: 0xffe2a0 }, 0, 2.36, 0);
  const beacon = add(new THREE.SphereGeometry(0.1, 8, 8), { color: 0xff3020 }, -3.6, 2.5, 0);
  for (const side of [-1, 1]) {
    const beam = add(new THREE.ConeGeometry(2.2, 11, 24, 1, true), { ...faint, color: 0xfff2c4, opacity: 0.05, fog: false }, 0.9, 1.6, side * 6.2);
    beam.rotation.x = side * (-Math.PI / 2 + 0.14);
    add(new THREE.SphereGeometry(0.14, 10, 8), { color: 0xffffff }, 0.9, 2.3, side * 1.05);
  }

  let t = 0;
  return {
    group,
    update(dt) {
      t += dt;
      rotor.rotation.y += dt * 17;
      tail.rotation.z += dt * 23;
      beacon.material.color.setRGB(0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 4)), 0.08, 0.05);
    },
  };
}
