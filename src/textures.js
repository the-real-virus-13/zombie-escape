import * as THREE from 'three';

// Deterministic noise so the building looks the same on every load.
let seed = 7;
export const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function speckle(g, w, h, n, alpha) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rand() < 0.5 ? `rgba(0,0,0,${rand() * alpha})` : `rgba(255,255,255,${rand() * alpha * 0.6})`;
    const s = 1 + rand() * 3;
    g.fillRect(rand() * w, rand() * h, s, s);
  }
}

function stains(g, w, h, n, colour) {
  for (let i = 0; i < n; i++) {
    const [x, y, r] = [rand() * w, rand() * h, 20 + rand() * 70];
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${colour},0.28)`);
    grad.addColorStop(1, `rgba(${colour},0)`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

// One tile covers 4 x 4 metres, matching the height of a floor.
const wall = () =>
  canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#a79f86';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#4d6158';
    g.fillRect(0, h * 0.66, w, h * 0.34);
    g.fillStyle = '#2c332f';
    g.fillRect(0, h * 0.652, w, 6);
    g.fillRect(0, h * 0.965, w, h * 0.035);
    stains(g, w, h, 14, '40,30,15');
    for (let i = 0; i < 16; i++) {
      const x = rand() * w;
      g.fillStyle = `rgba(35,28,18,${0.08 + rand() * 0.14})`;
      g.fillRect(x, 0, 2 + rand() * 7, h * (0.2 + rand() * 0.6));
    }
    speckle(g, w, h, 5000, 0.12);
  });

const tiles = () =>
  canvas(512, 512, (g, w, h) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = ((i + j) % 2 ? 62 : 104) + rand() * 14;
        g.fillStyle = `rgb(${v},${v * 0.96},${v * 0.86})`;
        g.fillRect((i * w) / n, (j * h) / n, w / n - 1.5, h / n - 1.5);
      }
    }
    stains(g, w, h, 10, '25,16,8');
    speckle(g, w, h, 4000, 0.18);
  });

const concrete = () =>
  canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#7c7c78';
    g.fillRect(0, 0, w, h);
    stains(g, w, h, 18, '25,25,25');
    speckle(g, w, h, 9000, 0.16);
  });

const windows = () =>
  canvas(256, 512, (g, w, h) => {
    g.fillStyle = '#05070c';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 20; y++) {
        if (rand() > 0.22) continue;
        g.fillStyle = rand() < 0.75 ? '#c79a55' : '#7f9bbd';
        g.globalAlpha = 0.35 + rand() * 0.65;
        g.fillRect(x * 32 + 9, y * 25.6 + 7, 14, 12);
      }
    }
    g.globalAlpha = 1;
  });

export function sign(text, { bg = '#10241a', fg = '#8dffb0', w = 256, h = 96, size = 52 } = {}) {
  return canvas(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.lineWidth = 4;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg;
    g.font = `bold ${size}px Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 3);
  });
}

let cached;
export function materials() {
  if (cached) return cached;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  cached = {
    wall: std({ map: wall() }),
    floor: std({ map: tiles(), roughness: 0.55 }),
    concrete: std({ map: concrete() }),
    roof: std({ map: concrete(), color: 0x8a8f99 }),
    ceiling: std({ map: concrete(), color: 0xb5b1a4 }),
    wood: std({ color: 0x4b2d1a, roughness: 0.7 }),
    card: std({ color: 0x8a6a42 }),
    metal: std({ color: 0x59636b, roughness: 0.45, metalness: 0.6 }),
    rail: std({ color: 0x8a2f22, roughness: 0.5, metalness: 0.4 }),
    door: std({ color: 0x7e2c22, roughness: 0.5, metalness: 0.3 }),
    brass: std({ color: 0xc39a45, roughness: 0.3, metalness: 0.8 }),
    dark: std({ color: 0x14171a }),
    blood: std({ color: 0x3d0705, roughness: 0.35, transparent: true, opacity: 0.85, depthWrite: false }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff0c8 }),
    yellow: std({ color: 0xd9b21c, emissive: 0x4d3c00 }),
    city: new THREE.MeshBasicMaterial({ map: windows(), fog: false }),
  };
  return cached;
}
