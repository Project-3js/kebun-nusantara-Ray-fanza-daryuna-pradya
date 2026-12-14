import * as THREE from 'three';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import type { WorkshopId } from './layout';

/**
 * The region workshops (v1.9): open pavilions in each region's own style, with what is made
 * there laid out to be seen. Each faces +z before rotation, inside a 3.8 × 3.0 m footprint;
 * the farmer works them from the front, so nothing stands there.
 */

const WOOD = '#8a5a34';
const WOOD_DARK = '#5e3b22';
const BAMBOO = '#c9ad6a';
const BAMBOO_DARK = '#a8864f';
const THATCH = '#8c5a30';
const STONE = '#9a9486';
const TRAY = '#c9ad6a';

/** A round woven tray (tampah) with something spread on it. */
function tray(parts: THREE.BufferGeometry[], x: number, y: number, z: number, r: number, heap: string, rng: () => number, bits = 0, bitColor = heap): void {
  parts.push(paint(new THREE.CylinderGeometry(r, r * 0.92, 0.06, 12), TRAY, { position: [x, y, z] }));
  parts.push(paint(new THREE.CylinderGeometry(r * 0.82, r * 0.82, 0.04, 12), heap, { position: [x, y + 0.04, z] }, 0.05, rng));
  for (let i = 0; i < bits; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * r * 0.7;
    parts.push(paint(new THREE.IcosahedronGeometry(0.035, 0), bitColor, { position: [x + Math.cos(a) * d, y + 0.08, z + Math.sin(a) * d] }));
  }
}

/** A gable roof over the given half-width, depth and eave height, rising to the ridge. */
function gableRoof(parts: THREE.BufferGeometry[], halfW: number, depth: number, eave: number, rise: number, color: string, ridge: string): void {
  const slope = Math.hypot(halfW, rise);
  const angle = Math.atan2(rise, halfW);
  for (const side of [-1, 1]) {
    const g = paint(new THREE.BoxGeometry(slope + 0.35, 0.12, depth), color);
    g.rotateZ(side * -angle);
    g.translate(side * (halfW / 2), eave + rise / 2, 0);
    parts.push(g);
  }
  parts.push(paint(new THREE.BoxGeometry(0.22, 0.18, depth + 0.1), ridge, { position: [0, eave + rise + 0.05, 0] }));
}

/** Rumah teh & kopi: a wooden highland house, open at the front, with an ijuk-black roof. */
function teaHouseGeometry(): THREE.BufferGeometry {
  const rng = createRng(1901);
  const parts: THREE.BufferGeometry[] = [];
  // Stone footings and a raised plank floor.
  for (const sx of [-1.65, 0, 1.65]) for (const sz of [-1.25, 1.25]) parts.push(paint(new THREE.BoxGeometry(0.34, 0.3, 0.34), STONE, { position: [sx, 0.15, sz] }, 0.04, rng));
  parts.push(paint(new THREE.BoxGeometry(3.8, 0.16, 3.0), WOOD, { position: [0, 0.38, 0] }, 0.03, rng));
  for (let i = 0; i < 7; i++) parts.push(paint(new THREE.BoxGeometry(3.78, 0.02, 0.02), WOOD_DARK, { position: [0, 0.465, -1.3 + i * 0.43] }));
  // A step up at the front.
  parts.push(paint(new THREE.BoxGeometry(1.2, 0.14, 0.4), WOOD_DARK, { position: [0, 0.17, 1.66] }));
  // Posts, a woven back wall and low woven side walls.
  for (const sx of [-1.8, 1.8]) for (const sz of [-1.4, 1.4]) parts.push(paint(new THREE.CylinderGeometry(0.08, 0.09, 2.3, 6), WOOD_DARK, { position: [sx, 1.6, sz] }));
  parts.push(paint(new THREE.BoxGeometry(3.6, 1.9, 0.08), '#cdb27a', { position: [0, 1.4, -1.42] }, 0.03, rng));
  for (let i = 0; i < 9; i++) parts.push(paint(new THREE.BoxGeometry(0.03, 1.9, 0.02), BAMBOO_DARK, { position: [-1.6 + i * 0.4, 1.4, -1.37] }));
  for (const sx of [-1.82, 1.82]) parts.push(paint(new THREE.BoxGeometry(0.08, 0.8, 2.8), '#cdb27a', { position: [sx, 0.86, 0] }, 0.03, rng));
  // The roof, steep for the highland rain.
  gableRoof(parts, 2.25, 3.6, 2.75, 1.25, '#3b3631', '#2a2622');
  parts.push(paint(new THREE.BoxGeometry(3.7, 0.12, 0.1), WOOD_DARK, { position: [0, 2.7, 1.42] }));
  // Inside: a rack of drying trays of tea leaves on the left, the coffee roaster on the right.
  for (const sx of [-1.55, -0.75]) for (const y of [0.7, 1.15]) parts.push(paint(new THREE.BoxGeometry(0.05, 0.05, 1.5), BAMBOO_DARK, { position: [sx, y, -0.55] }));
  for (const sx of [-1.55, -0.75]) for (const sz of [-1.25, 0.15]) parts.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 4), BAMBOO_DARK, { position: [sx, 1.0, sz] }));
  tray(parts, -1.15, 0.74, -0.95, 0.38, '#5d7a2e', rng, 8, '#7a9a3a');
  tray(parts, -1.15, 0.74, -0.15, 0.38, '#6b7a32', rng, 8, '#4f6a26');
  tray(parts, -1.15, 1.19, -0.55, 0.38, '#4f6a26', rng, 6, '#3f5a20');
  // Clay stove with a wide pan of roasting beans, a sack of cherries beside it.
  parts.push(paint(new THREE.BoxGeometry(0.9, 0.5, 0.7), '#a8552e', { position: [1.15, 0.71, -0.85] }, 0.04, rng));
  parts.push(paint(new THREE.BoxGeometry(0.34, 0.24, 0.05), '#2a1a12', { position: [1.15, 0.62, -0.49] }));
  parts.push(paint(new THREE.CylinderGeometry(0.4, 0.26, 0.14, 12), '#3a3a3a', { position: [1.15, 1.02, -0.85] }));
  parts.push(paint(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 12), '#4a2e1c', { position: [1.15, 1.08, -0.85] }, 0.05, rng));
  parts.push(paint(new THREE.CylinderGeometry(0.26, 0.3, 0.6, 7), '#c9a36a', { position: [1.3, 0.76, 0.25] }, 0.06, rng));
  for (let i = 0; i < 5; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.05, 0), '#a3241c', { position: [1.24 + (i % 3) * 0.06, 1.07, 0.2 + (i % 2) * 0.08] }));
  // A kettle for the pickers' tea, on a low table at the front.
  parts.push(paint(new THREE.BoxGeometry(0.8, 0.06, 0.5), WOOD, { position: [0.1, 0.72, 0.85] }));
  for (const sx of [-0.25, 0.45]) parts.push(paint(new THREE.BoxGeometry(0.05, 0.26, 0.4), WOOD_DARK, { position: [sx, 0.58, 0.85] }));
  parts.push(paint(new THREE.SphereGeometry(0.13, 8, 6), '#5a6a6a', { position: [0.0, 0.85, 0.85], scale: [1, 0.85, 1] }));
  parts.push(paint(new THREE.CylinderGeometry(0.02, 0.03, 0.18, 4), '#5a6a6a', { position: [0.15, 0.88, 0.85], rotation: [0, 0, -1.0] }));
  for (const sx of [0.3, 0.42]) parts.push(paint(new THREE.CylinderGeometry(0.04, 0.035, 0.07, 8), '#f2ead8', { position: [sx, 0.79, 0.8] }));
  return mergeParts(parts);
}

/** Jemuran rempah: a bamboo pavilion on stilts under thatch, its floor laid with drying trays. */
function spiceShedGeometry(): THREE.BufferGeometry {
  const rng = createRng(1902);
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1.7, 0, 1.7]) for (const sz of [-1.3, 1.3]) parts.push(paint(new THREE.CylinderGeometry(0.08, 0.1, 2.8, 6), BAMBOO, { position: [sx, 1.4, sz] }));
  // The slatted floor, raised off the damp ground.
  parts.push(paint(new THREE.BoxGeometry(3.8, 0.1, 3.0), BAMBOO_DARK, { position: [0, 0.62, 0] }));
  for (let i = 0; i < 12; i++) parts.push(paint(new THREE.CylinderGeometry(0.045, 0.045, 3.0, 5), BAMBOO, { position: [-1.65 + i * 0.3, 0.7, 0], rotation: [Math.PI / 2, 0, 0] }));
  // A ladder of bamboo at the front.
  for (const sx of [-0.3, 0.3]) parts.push(paint(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5), BAMBOO, { position: [sx, 0.38, 1.62], rotation: [0.45, 0, 0] }));
  for (const y of [0.2, 0.45]) parts.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 5), BAMBOO_DARK, { position: [0, y, 1.72 - y * 0.45], rotation: [0, 0, Math.PI / 2] }));
  // A thatched hip roof.
  parts.push(paint(new THREE.ConeGeometry(2.9, 1.4, 4, 1, true), THATCH, { position: [0, 3.4, 0], rotation: [0, Math.PI / 4, 0], scale: [1.18, 1, 0.95] }, 0.05, rng));
  parts.push(paint(new THREE.BoxGeometry(4.4, 0.08, 0.1), WOOD_DARK, { position: [0, 2.72, 1.42] }));
  parts.push(paint(new THREE.BoxGeometry(4.4, 0.08, 0.1), WOOD_DARK, { position: [0, 2.72, -1.42] }));
  // Trays of spices drying: turmeric, cloves, pepper, nutmeg and vanilla pods.
  tray(parts, -1.2, 0.76, -0.75, 0.42, '#e2a019', rng, 10, '#c98a12');
  tray(parts, -0.15, 0.76, -0.85, 0.42, '#8a3a22', rng, 12, '#6a2a18');
  tray(parts, 0.95, 0.76, -0.75, 0.42, '#2e2a22', rng, 10, '#4a4236');
  tray(parts, -0.7, 0.76, 0.3, 0.38, '#b06a3a', rng, 8, '#7a4a2a');
  tray(parts, 0.5, 0.76, 0.35, 0.38, '#d9c48d', rng);
  for (let i = 0; i < 7; i++) parts.push(paint(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 4), '#3b2414', { position: [0.32 + i * 0.06, 0.84, 0.35], rotation: [Math.PI / 2, 0, 0.2] }));
  // Under the floor: sacks and a stone mortar with its pestle.
  for (const [x, z, c] of [[-1.3, 0.7, '#c9a36a'], [-0.85, 0.95, '#b89058']] as const) parts.push(paint(new THREE.CylinderGeometry(0.22, 0.26, 0.5, 7), c, { position: [x, 0.25, z] }, 0.06, rng));
  parts.push(paint(new THREE.CylinderGeometry(0.26, 0.3, 0.42, 8), STONE, { position: [1.25, 0.21, 0.85] }, 0.05, rng));
  parts.push(paint(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 5), WOOD_DARK, { position: [1.25, 0.65, 0.85], rotation: [0.25, 0, 0.1] }));
  return mergeParts(parts);
}

/** Dapur buah: an orchard kitchen under a clay-tiled roof, the dodol pan on its stove. */
function fruitKitchenGeometry(): THREE.BufferGeometry {
  const rng = createRng(1903);
  const parts: THREE.BufferGeometry[] = [];
  // A brick floor and four posts.
  parts.push(paint(new THREE.BoxGeometry(3.8, 0.14, 3.0), '#b0745a', { position: [0, 0.07, 0] }, 0.03, rng));
  for (let i = 0; i < 6; i++) parts.push(paint(new THREE.BoxGeometry(3.78, 0.01, 0.02), '#8a5440', { position: [0, 0.145, -1.25 + i * 0.5] }));
  for (const sx of [-1.75, 1.75]) for (const sz of [-1.35, 1.35]) parts.push(paint(new THREE.BoxGeometry(0.16, 2.5, 0.16), WOOD, { position: [sx, 1.32, sz] }));
  // A low brick wall at the back, where the stove is.
  parts.push(paint(new THREE.BoxGeometry(3.5, 1.0, 0.18), '#c0806a', { position: [0, 0.64, -1.35] }, 0.03, rng));
  // The tiled roof.
  gableRoof(parts, 2.2, 3.5, 2.55, 0.95, '#b5562e', '#8a3e22');
  parts.push(paint(new THREE.BoxGeometry(3.66, 0.12, 0.12), WOOD_DARK, { position: [0, 2.5, 1.37] }));
  // The clay stove with the wide copper pan of dodol and its paddle.
  parts.push(paint(new THREE.BoxGeometry(1.4, 0.62, 0.8), '#a8552e', { position: [-0.6, 0.45, -0.75] }, 0.04, rng));
  for (const sx of [-0.9, -0.3]) parts.push(paint(new THREE.BoxGeometry(0.3, 0.24, 0.05), '#2a1a12', { position: [sx, 0.34, -0.34] }));
  parts.push(paint(new THREE.CylinderGeometry(0.52, 0.34, 0.2, 14), '#b87333', { position: [-0.75, 0.86, -0.75] }));
  parts.push(paint(new THREE.CylinderGeometry(0.46, 0.46, 0.03, 14), '#6a4a1e', { position: [-0.75, 0.93, -0.75] }, 0.04, rng));
  parts.push(paint(new THREE.BoxGeometry(0.08, 0.9, 0.04), WOOD_DARK, { position: [-0.6, 1.25, -0.6], rotation: [0.5, 0, 0.35] }));
  parts.push(paint(new THREE.CylinderGeometry(0.16, 0.12, 0.12, 8), '#3a3a3a', { position: [0.05, 0.82, -0.8] }));
  // A table at the side with jars of es buah and a tray of candied salak.
  parts.push(paint(new THREE.BoxGeometry(1.1, 0.06, 0.7), WOOD, { position: [1.15, 0.82, -0.6] }));
  for (const [x, z] of [[0.7, -0.85], [1.6, -0.85], [0.7, -0.35], [1.6, -0.35]] as const) parts.push(paint(new THREE.BoxGeometry(0.05, 0.7, 0.05), WOOD_DARK, { position: [x, 0.47, z] }));
  for (const [x, c] of [[0.8, '#e86a8a'], [1.05, '#f2c94c'], [1.3, '#7ac0a0']] as const) {
    parts.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.26, 8), c, { position: [x, 0.98, -0.75] }));
    parts.push(paint(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 8), '#eef2f0', { position: [x, 1.13, -0.75] }));
  }
  tray(parts, 1.35, 0.87, -0.4, 0.26, '#b5652e', rng, 6, '#8a4a22');
  // Baskets of fruit at the front corners: salak, rambutan and a durian.
  const basket = (x: number, z: number, fruit: string, n: number, size: number): void => {
    parts.push(paint(new THREE.CylinderGeometry(0.32, 0.24, 0.3, 9), BAMBOO_DARK, { position: [x, 0.29, z] }, 0.04, rng));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      parts.push(paint(new THREE.IcosahedronGeometry(size, 0), fruit, { position: [x + Math.cos(a) * 0.16, 0.48 + (i % 2) * 0.05, z + Math.sin(a) * 0.16] }, 0.1, rng));
    }
  };
  basket(-1.35, 0.95, '#7a3e22', 6, 0.08);
  basket(-0.65, 1.05, '#d0302a', 7, 0.07);
  parts.push(paint(new THREE.CylinderGeometry(0.32, 0.24, 0.3, 9), BAMBOO_DARK, { position: [1.3, 0.29, 0.95] }, 0.04, rng));
  parts.push(paint(new THREE.IcosahedronGeometry(0.24, 0), '#9aa83a', { position: [1.3, 0.56, 0.95], scale: [1, 1.2, 1] }, 0.12, rng));
  for (let i = 0; i < 8; i++) parts.push(paint(new THREE.ConeGeometry(0.04, 0.1, 4), '#6a7a2a', { position: [1.3 + Math.cos(i) * 0.22, 0.56 + Math.sin(i * 2.3) * 0.18, 0.95 + Math.sin(i) * 0.22] }));
  return mergeParts(parts);
}

export const WORKSHOP_MODELS: Readonly<Record<WorkshopId, () => THREE.BufferGeometry>> = {
  'tea-house': teaHouseGeometry,
  'spice-shed': spiceShedGeometry,
  'fruit-kitchen': fruitKitchenGeometry,
};

/** Where the sparkle hangs when goods are ready (above the roof). */
export const WORKSHOP_TOP: Readonly<Record<WorkshopId, number>> = { 'tea-house': 4.6, 'spice-shed': 4.6, 'fruit-kitchen': 4.0 };

/** The name board on each workshop's front (model space): x, y, z, width, height. */
export const WORKSHOP_PLAQUE: Readonly<Record<WorkshopId, readonly [number, number, number, number, number]>> = {
  'tea-house': [0, 2.45, 1.47, 1.3, 0.34],
  'spice-shed': [0, 2.42, 1.49, 1.3, 0.34],
  'fruit-kitchen': [0, 2.25, 1.45, 1.3, 0.34],
};
