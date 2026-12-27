import * as THREE from 'three';

const SKIN = [0x7d9466, 0x8a9a7a, 0x6f8a72, 0x93926b];
const SHIRT = [0x3b4a66, 0x6b2f2a, 0x57523f, 0x3d5a45, 0x70707a];
const PANTS = [0x23262e, 0x3a3128, 0x2b3a4a];
const cache = new Map();
const lambert = (color) => {
  if (!cache.has(color)) cache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
  return cache.get(color);
};
const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
const geos = {
  torso: new THREE.CylinderGeometry(0.25, 0.19, 0.62, 8).scale(1, 1, 0.68),
  hips: new THREE.BoxGeometry(0.36, 0.2, 0.25),
  head: new THREE.SphereGeometry(0.155, 12, 10).scale(0.9, 1.18, 1),
  jaw: new THREE.CylinderGeometry(0.085, 0.06, 0.08, 8),
  hair: new THREE.SphereGeometry(0.165, 10, 6, 0, Math.PI * 2, 0, 1.25).scale(0.93, 1.18, 1.02),
  eye: new THREE.SphereGeometry(0.024, 6, 6),
  sleeve: new THREE.CylinderGeometry(0.075, 0.07, 0.32, 7).translate(0, -0.14, 0),
  fore: new THREE.CylinderGeometry(0.052, 0.042, 0.3, 7).translate(0, -0.15, 0),
  hand: new THREE.BoxGeometry(0.08, 0.15, 0.05).translate(0, -0.36, 0),
  thigh: new THREE.CylinderGeometry(0.095, 0.075, 0.44, 7).translate(0, -0.2, 0),
  shin: new THREE.CylinderGeometry(0.07, 0.055, 0.42, 7).translate(0, -0.2, 0),
  shoe: new THREE.BoxGeometry(0.11, 0.09, 0.26).translate(0, -0.42, 0.05),
  gore: new THREE.CircleGeometry(0.1, 7).scale(0.8, 1.5, 1),
};

// Faces +z, feet at y = 0.
export function createZombie(index) {
  const group = new THREE.Group();
  const skin = lambert(SKIN[index % SKIN.length]);
  const shirt = lambert(SHIRT[index % SHIRT.length]);
  const pants = lambert(PANTS[index % PANTS.length]);
  const dark = lambert(0x17110d);
  const mesh = (geo, material, x, y, z, parent) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const pivot = (x, y, z, parent) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const body = pivot(0, 0.9, 0, group);
  mesh(geos.hips, pants, 0, 0, 0, body);
  const chest = pivot(0, 0.08, 0, body);
  mesh(geos.torso, shirt, 0, 0.31, 0, chest);
  mesh(geos.gore, lambert(0x2e0605), index % 2 ? 0.05 : -0.06, 0.34, 0.172, chest).rotation.z = index;
  const head = pivot(0, 0.72, 0.05, chest);
  mesh(geos.head, skin, 0, 0.1, 0, head);
  if (index % 3) mesh(geos.hair, dark, 0, 0.12, -0.02, head);
  const jaw = mesh(geos.jaw, skin, 0, -0.06, 0.06, head);
  mesh(geos.jaw, lambert(0x2a0504), 0, -0.02, 0.055, head).scale.set(0.8, 0.8, 1);
  for (const x of [-0.055, 0.055]) mesh(geos.eye, eyeMat, x, 0.12, 0.137, head);

  const limbs = [-1, 1].map((side) => {
    const arm = pivot(side * 0.29, 0.55, 0, chest);
    mesh(geos.sleeve, shirt, 0, 0, 0, arm);
    const elbow = pivot(0, -0.28, 0, arm);
    mesh(geos.fore, skin, 0, 0, 0, elbow);
    mesh(geos.hand, skin, 0, 0, 0, elbow);
    const leg = pivot(side * 0.1, -0.04, 0, body);
    mesh(geos.thigh, pants, 0, 0, 0, leg);
    const knee = pivot(0, -0.42, 0, leg);
    mesh(geos.shin, pants, 0, 0, 0, knee);
    mesh(geos.shoe, dark, 0, 0, 0, knee);
    return { side, arm, elbow, leg, knee };
  });
  group.scale.setScalar(0.94 + ((index * 37) % 10) / 70);
  const offset = index * 1.7;
  let mix = 0;

  return {
    group,
    // time is horde time, so animation slows with the horde. banging: at a door.
    animate(time, dt, banging) {
      mix += ((banging ? 1 : 0) - mix) * Math.min(1, dt * 8);
      const t = time * 9 + offset;
      const run = 1 - mix;
      for (const { side, arm, elbow, leg, knee } of limbs) {
        const swing = Math.sin(t) * side;
        const pound = Math.max(0, Math.sin(time * 7 + offset + side)) * mix;
        leg.rotation.x = swing * 0.85 * run;
        knee.rotation.x = Math.max(0, Math.sin(t + side * 0.9) * side) * 1.2 * run + 0.1;
        arm.rotation.x = -1.35 - swing * 0.25 * run - pound * 1.1;
        arm.rotation.z = side * (0.12 + 0.1 * Math.sin(t * 0.4));
        elbow.rotation.x = -0.25 - pound * 0.6;
      }
      body.position.y = 0.9 + Math.abs(Math.cos(t)) * 0.06 * run;
      chest.rotation.set(0.28 * run + 0.12, Math.sin(t) * 0.12, Math.sin(t * 0.5) * 0.08);
      head.rotation.set(-0.2, Math.sin(t * 0.37) * 0.2, Math.sin(offset) * 0.35);
      jaw.position.y = -0.075 - 0.03 * (1 + Math.sin(time * 5 + offset));
    },
  };
}
