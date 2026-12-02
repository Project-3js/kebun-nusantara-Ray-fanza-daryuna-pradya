import * as THREE from 'three';
import type { AnimalKind } from '../config/livestock';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';

/**
 * Procedural models for placeable structures, built around the footprint’s centre with the
 * footprint’s width along x and depth along z. Glowing parts are returned separately.
 */

const WOOD = '#8a5a34';
const WOOD_DARK = '#5e3b22';
const BAMBOO = '#c9ad6a';
const THATCH = '#9a6a38';

function fenceRing(parts: THREE.BufferGeometry[], w: number, d: number, h: number, gap = true): void {
  const runs: Array<[number, number, number, number]> = [
    [-w / 2, -d / 2, w / 2, -d / 2],
    [w / 2, -d / 2, w / 2, d / 2],
    [-w / 2, -d / 2, -w / 2, d / 2],
  ];
  if (gap) runs.push([-w / 2, d / 2, -0.4, d / 2], [0.4, d / 2, w / 2, d / 2]);
  else runs.push([-w / 2, d / 2, w / 2, d / 2]);
  for (const [ax, az, bx, bz] of runs) {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(2, Math.round(len / 0.6) + 1);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      parts.push(paint(new THREE.CylinderGeometry(0.04, 0.05, h, 5), BAMBOO, { position: [ax + (bx - ax) * t, h / 2, az + (bz - az) * t] }));
    }
    const rail = paint(new THREE.BoxGeometry(0.05, 0.05, len), '#b8995a');
    rail.rotateY(Math.atan2(bx - ax, bz - az));
    rail.translate((ax + bx) / 2, h * 0.75, (az + bz) / 2);
    parts.push(rail);
  }
}

/**
 * Where the flame sits on a structure that gives light (model coordinates, before the
 * structure's turn), and how much it flickers. Matches the glow parts below.
 */
export function lightAnchor(kind: string): { x: number; y: number; z: number; flicker: number } | null {
  switch (kind) {
    case 'torch':
      return { x: 0, y: 2.16, z: 0, flicker: 1 };
    case 'lantern':
      return { x: 0.5, y: 1.75, z: 0, flicker: 0.25 };
    default:
      return null;
  }
}

export function structureGeometry(kind: string, w: number, d: number): { body: THREE.BufferGeometry; glow: THREE.BufferGeometry | null } {
  const rng = createRng(kind.length * 389);
  const parts: THREE.BufferGeometry[] = [];
  let glow: THREE.BufferGeometry | null = null;
  switch (kind) {
    case 'chicken-coop': {
      parts.push(paint(new THREE.BoxGeometry(w - 0.1, 0.06, d - 0.1), '#b99a62', { position: [0, 0.03, 0] }, 0.08, rng));
      fenceRing(parts, w - 0.2, d - 0.2, 0.7);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.05, 0.06, 0.6, 5), WOOD_DARK, { position: [-0.55 + sx * 0.5, 0.3, -0.55 + sz * 0.45] }));
      parts.push(paint(new THREE.BoxGeometry(1.2, 0.7, 1.0), '#c9a46a', { position: [-0.55, 0.95, -0.55] }, 0.06, rng));
      parts.push(paint(new THREE.ConeGeometry(1.0, 0.6, 4), THATCH, { position: [-0.55, 1.6, -0.55], rotation: [0, Math.PI / 4, 0], scale: [1, 1, 0.85] }, 0.06, rng));
      parts.push(paint(new THREE.BoxGeometry(0.12, 0.05, 0.9), WOOD, { position: [-0.0, 0.35, 0.05], rotation: [0.5, 0, 0] }));
      break;
    }
    case 'duck-pen': {
      parts.push(paint(new THREE.BoxGeometry(w - 0.1, 0.05, d - 0.1), '#9fb85a', { position: [0, 0.025, 0] }, 0.08, rng));
      fenceRing(parts, w - 0.2, d - 0.2, 0.55);
      parts.push(paint(new THREE.CylinderGeometry(0.95, 0.95, 0.04, 14), '#5aaed0', { position: [0.6, 0.07, 0.2] }));
      parts.push(paint(new THREE.TorusGeometry(0.95, 0.07, 4, 14), '#9a9486', { position: [0.6, 0.08, 0.2], rotation: [Math.PI / 2, 0, 0] }));
      parts.push(paint(new THREE.BoxGeometry(1.0, 0.6, 0.8), '#c9a46a', { position: [-1.1, 0.3, -0.8] }, 0.06, rng));
      parts.push(paint(new THREE.ConeGeometry(0.85, 0.45, 4), THATCH, { position: [-1.1, 0.82, -0.8], rotation: [0, Math.PI / 4, 0] }));
      break;
    }
    case 'goat-shed': {
      parts.push(paint(new THREE.BoxGeometry(w - 0.1, 0.06, d - 0.1), '#b0915a', { position: [0, 0.03, 0] }, 0.08, rng));
      fenceRing(parts, w - 0.2, d - 0.2, 0.9);
      for (const sx of [-1, 1]) for (const sz of [-1, 0]) parts.push(paint(new THREE.BoxGeometry(0.14, 1.9, 0.14), WOOD_DARK, { position: [sx * 1.4, 0.95, -1.4 + sz * -0.0 + (sz === 0 ? 1.0 : 0)] }));
      parts.push(paint(new THREE.BoxGeometry(3.0, 0.9, 0.1), WOOD, { position: [0, 0.45, -1.5] }, 0.06, rng));
      parts.push(paint(new THREE.BoxGeometry(3.3, 0.12, 1.9), THATCH, { position: [0, 2.0, -0.95], rotation: [0.25, 0, 0] }, 0.06, rng));
      for (let i = 0; i < 3; i++) parts.push(paint(new THREE.BoxGeometry(0.7, 0.45, 0.5), '#e0c46a', { position: [-0.9 + i * 0.75, 0.25, -1.1] }, 0.1, rng));
      break;
    }
    case 'torch': {
      parts.push(paint(new THREE.CylinderGeometry(0.06, 0.08, 1.8, 6), BAMBOO, { position: [0, 0.9, 0] }));
      parts.push(paint(new THREE.CylinderGeometry(0.1, 0.07, 0.25, 6), WOOD_DARK, { position: [0, 1.85, 0] }));
      glow = mergeParts([paint(new THREE.ConeGeometry(0.11, 0.35, 6), '#ffffff', { position: [0, 2.12, 0] })]);
      break;
    }
    case 'lantern': {
      parts.push(paint(new THREE.CylinderGeometry(0.06, 0.08, 2.1, 6), WOOD_DARK, { position: [0, 1.05, 0] }));
      parts.push(paint(new THREE.BoxGeometry(0.6, 0.06, 0.06), WOOD_DARK, { position: [0.25, 2.05, 0] }));
      glow = mergeParts([paint(new THREE.IcosahedronGeometry(0.2, 1), '#ffffff', { position: [0.5, 1.75, 0], scale: [1, 1.25, 1] })]);
      parts.push(paint(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8), '#2a1a10', { position: [0.5, 2.02, 0] }));
      break;
    }
    case 'flower-bed': {
      parts.push(paint(new THREE.BoxGeometry(w - 0.1, 0.2, d - 0.1), WOOD, { position: [0, 0.1, 0] }, 0.06, rng));
      parts.push(paint(new THREE.BoxGeometry(w - 0.25, 0.06, d - 0.25), '#5a3c22', { position: [0, 0.2, 0] }));
      const colors = ['#e8475f', '#f2c94c', '#e86fb0', '#f28c38', '#ffffff'];
      for (let i = 0; i < 9; i++) {
        const x = -w / 2 + 0.25 + rng() * (w - 0.5);
        const z = -d / 2 + 0.2 + rng() * (d - 0.4);
        parts.push(paint(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 3), '#4f8a3a', { position: [x, 0.35, z] }));
        parts.push(paint(new THREE.IcosahedronGeometry(0.09, 0), colors[i % colors.length]!, { position: [x, 0.52, z] }));
      }
      break;
    }
    case 'bench': {
      parts.push(paint(new THREE.BoxGeometry(1.6, 0.08, 0.45), BAMBOO, { position: [0, 0.45, 0] }, 0.06, rng));
      parts.push(paint(new THREE.BoxGeometry(1.6, 0.35, 0.06), BAMBOO, { position: [0, 0.68, -0.2] }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 5), WOOD_DARK, { position: [sx * 0.7, 0.22, sz * 0.18] }));
      break;
    }
    case 'penjor': {
      let x = 0;
      let y = 0;
      for (let i = 0; i < 8; i++) {
        const lean = i * 0.045;
        parts.push(paint(new THREE.CylinderGeometry(0.05 - i * 0.004, 0.06 - i * 0.004, 0.55, 5), i % 2 ? '#d9c07a' : '#cfb46a', { position: [x, y + 0.27, 0], rotation: [0, 0, -lean] }));
        x += Math.sin(lean) * 0.55;
        y += Math.cos(lean) * 0.53;
      }
      for (let i = 0; i < 6; i++) parts.push(paint(new THREE.ConeGeometry(0.05, 0.35, 3), '#f2e3a0', { position: [x - 0.05, y - 0.25 - i * 0.18, 0], rotation: [0, 0, 0.3] }));
      parts.push(paint(new THREE.IcosahedronGeometry(0.12, 0), '#e8475f', { position: [x, y - 1.3, 0] }));
      parts.push(paint(new THREE.CylinderGeometry(0.22, 0.26, 0.2, 8), '#8a8578', { position: [0, 0.1, 0] }));
      break;
    }
    case 'saung': {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), BAMBOO, { position: [sx * 1.2, 1.1, sz * 1.2] }));
      parts.push(paint(new THREE.BoxGeometry(2.6, 0.12, 2.6), WOOD, { position: [0, 0.6, 0] }, 0.06, rng));
      parts.push(paint(new THREE.ConeGeometry(2.2, 1.2, 4), THATCH, { position: [0, 2.7, 0], rotation: [0, Math.PI / 4, 0] }, 0.06, rng));
      parts.push(paint(new THREE.BoxGeometry(1.4, 0.04, 1.0), '#c9a35c', { position: [0, 0.68, 0] }));
      break;
    }
    case 'log-bench': {
      for (const sx of [-0.6, 0.6]) parts.push(paint(new THREE.CylinderGeometry(0.16, 0.16, 0.38, 7), '#7a5a3a', { position: [sx, 0.19, 0] }, 0.06, rng));
      parts.push(paint(new THREE.CylinderGeometry(0.17, 0.17, 1.7, 8), '#9a6b3c', { position: [0, 0.48, 0], rotation: [0, 0, Math.PI / 2] }, 0.06, rng));
      parts.push(paint(new THREE.BoxGeometry(1.6, 0.04, 0.22), '#b88a58', { position: [0, 0.63, 0] }));
      break;
    }
    case 'wood-fence': {
      for (const sx of [-0.9, 0, 0.9]) parts.push(paint(new THREE.BoxGeometry(0.1, 0.95, 0.1), '#7a5a3a', { position: [sx, 0.47, 0] }, 0.06, rng));
      for (const y of [0.35, 0.72]) parts.push(paint(new THREE.BoxGeometry(1.95, 0.1, 0.05), '#a8794a', { position: [0, y, 0.06] }, 0.06, rng));
      break;
    }
    case 'scarecrow': {
      parts.push(paint(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 5), '#8a5a34', { position: [0, 0.95, 0] }));
      parts.push(paint(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 5), '#8a5a34', { position: [0, 1.35, 0], rotation: [0, 0, Math.PI / 2] }));
      parts.push(paint(new THREE.ConeGeometry(0.32, 0.7, 7), '#d9c27a', { position: [0, 1.15, 0] }, 0.1, rng));
      parts.push(paint(new THREE.BoxGeometry(0.62, 0.3, 0.2), '#b8436b', { position: [0, 1.38, 0] }));
      parts.push(paint(new THREE.IcosahedronGeometry(0.16, 0), '#e8d9a8', { position: [0, 1.72, 0] }));
      parts.push(paint(new THREE.ConeGeometry(0.38, 0.18, 10, 1, true), '#cfa75a', { position: [0, 1.86, 0] }));
      for (const sx of [-0.66, 0.66]) parts.push(paint(new THREE.ConeGeometry(0.08, 0.22, 5), '#d9c27a', { position: [sx, 1.3, 0], rotation: [0, 0, Math.PI] }));
      break;
    }
    case 'stone-path': {
      for (let i = 0; i < 3; i++) parts.push(paint(new THREE.CylinderGeometry(0.26 + rng() * 0.08, 0.3, 0.06, 7), '#a8a294', { position: [(rng() - 0.5) * 0.5, 0.03, -0.3 + i * 0.3] }, 0.1, rng));
      break;
    }
    case 'bamboo-fence': {
      for (let i = 0; i < 5; i++) parts.push(paint(new THREE.CylinderGeometry(0.05, 0.06, 0.95, 5), BAMBOO, { position: [-0.8 + i * 0.4, 0.47, 0] }, 0.06, rng));
      for (const y of [0.35, 0.75]) parts.push(paint(new THREE.BoxGeometry(1.9, 0.05, 0.05), '#b8995a', { position: [0, y, 0.05] }));
      break;
    }
    default:
      parts.push(paint(new THREE.BoxGeometry(w * 0.8, 0.5, d * 0.8), WOOD, { position: [0, 0.25, 0] }));
  }
  return { body: mergeParts(parts), glow };
}

export function animalGeometry(kind: AnimalKind): THREE.BufferGeometry {
  switch (kind) {
    case 'chicken':
      return mergeParts([
        paint(new THREE.IcosahedronGeometry(0.16, 0), '#b8663a', { position: [0, 0.2, 0], scale: [1, 0.9, 1.25] }),
        paint(new THREE.IcosahedronGeometry(0.09, 0), '#c97a44', { position: [0, 0.36, 0.14] }),
        paint(new THREE.ConeGeometry(0.03, 0.07, 4), '#f2b531', { position: [0, 0.35, 0.24], rotation: [Math.PI / 2, 0, 0] }),
        paint(new THREE.BoxGeometry(0.04, 0.06, 0.06), '#d2361f', { position: [0, 0.45, 0.13] }),
        paint(new THREE.ConeGeometry(0.08, 0.16, 4), '#2a4a3a', { position: [0, 0.3, -0.2], rotation: [-1.0, 0, 0] }),
        paint(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 3), '#f2b531', { position: [0.05, 0.05, 0] }),
        paint(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 3), '#f2b531', { position: [-0.05, 0.05, 0] }),
      ]);
    case 'duck':
      return mergeParts([
        paint(new THREE.IcosahedronGeometry(0.18, 0), '#f4f0e4', { position: [0, 0.18, 0], scale: [1, 0.75, 1.35] }),
        paint(new THREE.IcosahedronGeometry(0.1, 0), '#f4f0e4', { position: [0, 0.36, 0.18] }),
        paint(new THREE.BoxGeometry(0.08, 0.03, 0.1), '#f28c38', { position: [0, 0.34, 0.3] }),
        paint(new THREE.ConeGeometry(0.06, 0.12, 4), '#e8e2d2', { position: [0, 0.24, -0.25], rotation: [-1.2, 0, 0] }),
      ]);
    case 'goat':
      return mergeParts([
        paint(new THREE.BoxGeometry(0.34, 0.32, 0.7), '#f0ead8', { position: [0, 0.55, 0] }),
        paint(new THREE.BoxGeometry(0.22, 0.24, 0.3), '#e8e0c8', { position: [0, 0.78, 0.42] }),
        paint(new THREE.ConeGeometry(0.03, 0.18, 4), '#6a5a48', { position: [0.06, 0.95, 0.38], rotation: [-0.5, 0, 0] }),
        paint(new THREE.ConeGeometry(0.03, 0.18, 4), '#6a5a48', { position: [-0.06, 0.95, 0.38], rotation: [-0.5, 0, 0] }),
        ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => paint(new THREE.CylinderGeometry(0.04, 0.035, 0.4, 5), '#d8d0b8', { position: [sx * 0.12, 0.2, sz * 0.25] }))),
        paint(new THREE.ConeGeometry(0.04, 0.12, 4), '#d8d0b8', { position: [0, 0.68, 0.58], rotation: [Math.PI, 0, 0] }),
      ]);
  }
}
