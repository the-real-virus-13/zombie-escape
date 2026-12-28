import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import url from '../assets/zombie.glb?url';

// Colours multiply the model's textures, so white leaves them unchanged.
const TINTS = {
  Skin: [0xffffff, 0xd8e6c4, 0xc4d8cc, 0xe6dcc0],
  Shirt: [0xffffff, 0xb8c4ff, 0xffb0a4, 0xb4dcb8, 0xd0c49c],
  Pants: [0xffffff, 0xd8c0a0, 0xa8b8d8],
};

// Loaded once, before the game starts.
const { scene: model, animations } = await new GLTFLoader().loadAsync(url);
const clip = (name) => THREE.AnimationClip.findByName(animations, name);
model.traverse((o) => {
  if (!o.isSkinnedMesh) return;
  o.castShadow = true;
  // Fixed bounds that fit every pose, so raised arms are never culled.
  o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.5);
});

// Kept between runs, because every skeleton owns a texture on the GPU.
const made = [];

// Faces +z, feet at y = 0.
export function createZombie(index) {
  return (made[index] ??= build(index));
}

function build(index) {
  const group = new THREE.Group();
  const body = clone(model);
  body.traverse((o) => {
    const tints = TINTS[o.material?.name];
    if (!tints) return;
    o.material = o.material.clone();
    o.material.color.setHex(tints[index % tints.length]);
  });
  group.add(body);
  group.scale.setScalar(0.94 + ((index * 37) % 10) / 70);

  const mixer = new THREE.AnimationMixer(body);
  const run = mixer.clipAction(clip('Run')).play();
  const bang = mixer.clipAction(clip('Bang')).play();
  const offset = index * 0.37; // keeps the horde out of step
  let mix = 0;

  return {
    group,
    // time is horde time, so animation slows with the horde. banging: at a door.
    animate(time, dt, banging) {
      mix += ((banging ? 1 : 0) - mix) * Math.min(1, dt * 8);
      for (const [action, weight] of [[run, 1 - mix], [bang, mix]]) {
        action.time = (time + offset) % action.getClip().duration;
        action.setEffectiveWeight(weight);
      }
      mixer.update(0);
    },
  };
}
