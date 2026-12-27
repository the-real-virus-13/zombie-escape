import * as THREE from 'three';

// Nose points along +x; skids rest on y = 0. Both side doors are open.
export function createChopper() {
  const group = new THREE.Group();
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.4, ...o });
  const olive = mat(0x5a6b42);
  const dark = mat(0x15181b);
  const glass = mat(0x22445a, { roughness: 0.1, transparent: true, opacity: 0.65 });
  const add = (geo, material, x, y, z, parent = group) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // Cabin: floor, roof and rear, leaving the sides open
  add(box(3.4, 0.2, 2), olive, 0, 0.7, 0);
  add(box(3.4, 0.22, 2), olive, 0, 2.45, 0);
  add(box(0.7, 1.7, 2), olive, -1.35, 1.6, 0);
  for (const z of [-0.95, 0.95]) {
    add(box(0.12, 1.7, 0.1), olive, 1.1, 1.6, z);
    add(box(0.75, 0.75, 0.1), olive, 1.4, 1.1, z);
  }
  add(box(0.5, 0.5, 1.5), dark, -0.75, 1.02, 0);
  const nose = add(new THREE.SphereGeometry(1, 16, 12), glass, 1.6, 1.5, 0);
  nose.scale.set(1.15, 0.85, 0.98);
  const chin = add(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), olive, 1.6, 1.3, 0);
  chin.scale.set(1.2, 0.72, 1.01);
  add(box(2, 0.45, 1.1), olive, -0.3, 2.75, 0);
  const boom = add(new THREE.CylinderGeometry(0.45, 0.16, 4.4, 10), olive, -3.8, 2.05, 0);
  boom.rotation.z = -Math.PI / 2;
  add(box(0.8, 1.5, 0.12), olive, -5.9, 2.6, 0);
  add(box(0.6, 0.08, 1.8), olive, -5.3, 2.1, 0);
  for (const z of [-0.95, 0.95]) {
    add(box(3.8, 0.09, 0.1), dark, 0.1, 0.06, z);
    for (const x of [-1, 1.1]) add(box(0.08, 0.65, 0.08), dark, x, 0.36, z);
  }

  const rotor = new THREE.Group();
  rotor.position.set(0, 3.2, 0);
  add(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 8), dark, 0, -0.15, 0, rotor);
  add(box(9.6, 0.05, 0.28), dark, 0, 0.1, 0, rotor);
  add(box(0.28, 0.05, 9.6), dark, 0, 0.1, 0, rotor);
  const disc = add(
    new THREE.CircleGeometry(4.8, 40),
    new THREE.MeshBasicMaterial({ color: 0x9aa4b0, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }),
    0, 0.12, 0, rotor,
  );
  disc.rotation.x = -Math.PI / 2;
  disc.castShadow = false;
  group.add(rotor);
  const tail = new THREE.Group();
  tail.position.set(-6, 2.8, 0.15);
  add(box(1.5, 0.14, 0.04), dark, 0, 0, 0, tail);
  add(box(0.14, 1.5, 0.04), dark, 0, 0, 0, tail);
  group.add(tail);

  // Cabin glow, beacon and a visible searchlight beam toward -z (the player)
  add(box(0.8, 0.05, 0.3), new THREE.MeshBasicMaterial({ color: 0xffe2a0 }), 0, 2.32, 0);
  const beacon = add(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3020 }), -0.3, 3.03, 0.5);
  for (const side of [-1, 1]) {
    const beam = add(
      new THREE.ConeGeometry(2.2, 11, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false, fog: false }),
      0.9, 1.6, side * 6.2,
    );
    beam.castShadow = false;
    beam.rotation.x = side * (-Math.PI / 2 + 0.14);
    add(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.9, 2.3, side * 1.05);
  }

  let t = 0;
  return {
    group,
    update(dt) {
      t += dt;
      rotor.rotation.y += dt * 17;
      tail.rotation.z += dt * 23;
      beacon.material.color.setScalar(1).setRGB(0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 4)), 0.08, 0.05);
    },
  };
}
