import * as THREE from 'three';
import type { CropDefinition, GrowthStage } from '../config/crops';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';

/**
 * Procedural low-poly crop models, one per crop and growth stage. Each geometry covers a
 * whole plot (a 2×2 planting) so a plot renders its crop in a single draw call.
 */

const SOIL_MOUND = '#5b3c22';
const SEED_COLOR = '#e8d3a0';
const SPROUT = '#86c25a';

type Parts = THREE.BufferGeometry[];

function leaf(parts: Parts, color: string, length: number, width: number, pitch: number, yaw: number, y: number, rng: () => number, droop = 0.25): void {
  const g = paint(new THREE.BoxGeometry(width, 0.02, length), color, undefined, 0.1, rng);
  g.translate(0, 0, length / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    p.setY(i, p.getY(i) - (z / length) * (z / length) * length * droop);
    p.setX(i, p.getX(i) * (1 - (z / length) * 0.7));
  }
  g.rotateX(-pitch);
  g.rotateY(yaw);
  g.translate(0, y, 0);
  parts.push(g);
}

function seedStage(parts: Parts, rng: () => number): void {
  parts.push(paint(new THREE.IcosahedronGeometry(0.2, 0), SOIL_MOUND, { position: [0, 0.02, 0], scale: [1.2, 0.35, 1.2] }, 0.1, rng));
  parts.push(paint(new THREE.SphereGeometry(0.045, 5, 4), SEED_COLOR, { position: [0.03, 0.08, 0.02] }));
}

function sproutStage(parts: Parts, rng: () => number): void {
  parts.push(paint(new THREE.CylinderGeometry(0.015, 0.02, 0.14, 4), SPROUT, { position: [0, 0.07, 0] }));
  leaf(parts, SPROUT, 0.14, 0.09, 0.5, 0.3, 0.13, rng, 0.2);
  leaf(parts, SPROUT, 0.14, 0.09, 0.5, 0.3 + Math.PI, 0.13, rng, 0.2);
}

function stalk(parts: Parts, crop: CropDefinition, scale: number, withProduce: boolean, rng: () => number): void {
  const h = crop.visual.height * scale;
  parts.push(paint(new THREE.CylinderGeometry(0.03, 0.045, h, 5), crop.visual.foliage, { position: [0, h / 2, 0] }, 0.08, rng));
  const leaves = 6;
  for (let i = 0; i < leaves; i++) {
    leaf(parts, crop.visual.foliage, 0.55 * scale + 0.1, 0.09, 0.55 + rng() * 0.3, (i / leaves) * Math.PI * 2 + rng(), h * (0.18 + (i / leaves) * 0.6), rng, 0.45);
  }
  if (withProduce) {
    parts.push(paint(new THREE.ConeGeometry(0.06, 0.2, 4), '#d9b66b', { position: [0, h + 0.08, 0] }));
    for (let i = 0; i < 2; i++) {
      const a = i * Math.PI + rng();
      const y = h * (0.45 + i * 0.12);
      parts.push(paint(new THREE.CylinderGeometry(0.055, 0.045, 0.26, 6), crop.visual.produce, { position: [Math.cos(a) * 0.07, y, Math.sin(a) * 0.07], rotation: [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45] }, 0.08, rng));
      parts.push(paint(new THREE.ConeGeometry(0.05, 0.14, 4), '#8fbf5a', { position: [Math.cos(a) * 0.1, y + 0.14, Math.sin(a) * 0.1], rotation: [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45] }));
    }
  }
}

function bush(parts: Parts, crop: CropDefinition, scale: number, withProduce: boolean, rng: () => number): void {
  const h = crop.visual.height * scale;
  parts.push(paint(new THREE.CylinderGeometry(0.025, 0.035, h * 0.5, 5), '#5a7a35', { position: [0, h * 0.25, 0] }));
  const blobs = 4;
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * Math.PI * 2 + rng();
    const r = 0.13 * scale;
    parts.push(paint(new THREE.IcosahedronGeometry(0.2 * scale + 0.04, 0), crop.visual.foliage, { position: [Math.cos(a) * r, h * (0.55 + rng() * 0.3), Math.sin(a) * r] }, 0.14, rng));
  }
  parts.push(paint(new THREE.IcosahedronGeometry(0.2 * scale + 0.05, 0), crop.visual.foliage, { position: [0, h * 0.95, 0] }, 0.14, rng));
  if (withProduce) {
    const pendant = crop.id === 'chili';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng() * 0.5;
      const r = 0.2 * scale + 0.03;
      const y = h * (0.45 + rng() * 0.45);
      const pos: [number, number, number] = [Math.cos(a) * r, y, Math.sin(a) * r];
      if (pendant) parts.push(paint(new THREE.ConeGeometry(0.035, 0.17, 5), crop.visual.produce, { position: [pos[0], pos[1] - 0.06, pos[2]], rotation: [Math.PI + (rng() - 0.5) * 0.5, 0, (rng() - 0.5) * 0.5] }));
      else parts.push(paint(new THREE.IcosahedronGeometry(0.07, 1), crop.visual.produce, { position: pos }, 0.06, rng));
    }
  }
}

function rosette(parts: Parts, crop: CropDefinition, scale: number, withProduce: boolean, rng: () => number): void {
  const leaves = 11;
  for (let i = 0; i < leaves; i++) {
    leaf(parts, crop.visual.foliage, 0.55 * scale + 0.08, 0.07, 0.9 - (i % 3) * 0.2, (i / leaves) * Math.PI * 2 + rng() * 0.3, 0.05, rng, 0.15);
  }
  if (withProduce) {
    parts.push(paint(new THREE.IcosahedronGeometry(0.17, 1), crop.visual.produce, { position: [0, 0.32, 0], scale: [1, 1.35, 1] }, 0.12, rng));
    for (let i = 0; i < 6; i++) leaf(parts, '#4f8a3a', 0.2, 0.05, 1.2, (i / 6) * Math.PI * 2, 0.52, rng, 0.05);
  }
}

function root(parts: Parts, crop: CropDefinition, scale: number, withProduce: boolean, rng: () => number): void {
  const h = crop.visual.height * scale;
  const stems = 3;
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * Math.PI * 2 + rng();
    const lean = 0.12;
    parts.push(paint(new THREE.CylinderGeometry(0.018, 0.026, h, 4), '#8a5a3a', { position: [Math.cos(a) * lean * 0.5, h / 2, Math.sin(a) * lean * 0.5], rotation: [Math.sin(a) * lean, 0, -Math.cos(a) * lean] }));
    for (let l = 0; l < 5; l++) leaf(parts, crop.visual.foliage, 0.26 * scale + 0.05, 0.06, 0.4 + rng() * 0.4, (l / 5) * Math.PI * 2 + a, h * 0.95, rng, 0.35);
  }
  if (withProduce) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      parts.push(paint(new THREE.IcosahedronGeometry(0.09, 0), crop.visual.produce, { position: [Math.cos(a) * 0.16, 0.04, Math.sin(a) * 0.16], scale: [1.7, 0.8, 1], rotation: [0, a, 0] }, 0.1, rng));
    }
  }
}

function vine(parts: Parts, crop: CropDefinition, scale: number, withProduce: boolean, rng: () => number): void {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.4;
    const r = (0.08 + rng() * 0.22) * (scale + 0.3);
    parts.push(paint(new THREE.IcosahedronGeometry(0.09 + 0.05 * scale, 0), crop.visual.foliage, { position: [Math.cos(a) * r, 0.08 + rng() * 0.12 * scale, Math.sin(a) * r], scale: [1.3, 0.55, 1.3] }, 0.12, rng));
  }
  if (withProduce) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      parts.push(paint(new THREE.IcosahedronGeometry(0.1, 0), crop.visual.produce, { position: [Math.cos(a) * 0.22, 0.05, Math.sin(a) * 0.22], scale: [1.8, 0.85, 1.1], rotation: [0, a, 0] }, 0.1, rng));
    }
  }
}

function tree(parts: Parts, crop: CropDefinition, scale: number, withProduce: boolean, rng: () => number): void {
  const h = crop.visual.height * scale;
  const palm = crop.id === 'coconut' || crop.id === 'banana';
  if (palm) {
    const trunkH = crop.id === 'coconut' ? h * 0.85 : h * 0.55;
    parts.push(paint(new THREE.CylinderGeometry(0.09 * scale + 0.04, 0.16 * scale + 0.05, trunkH, 6), crop.id === 'coconut' ? '#8b6a45' : '#7f9a4a', { position: [0, trunkH / 2, 0] }, 0.06, rng));
    const fronds = crop.id === 'coconut' ? 8 : 7;
    for (let i = 0; i < fronds; i++) leaf(parts, crop.visual.foliage, (crop.id === 'coconut' ? 1.5 : 1.1) * scale + 0.2, crop.id === 'coconut' ? 0.28 : 0.42, 0.25 + rng() * 0.3, (i / fronds) * Math.PI * 2, trunkH, rng, 0.5);
    if (withProduce) {
      for (let i = 0; i < (crop.id === 'coconut' ? 4 : 6); i++) {
        const a = (i / 6) * Math.PI * 2;
        const g = crop.id === 'coconut' ? new THREE.IcosahedronGeometry(0.17, 0) : new THREE.CapsuleGeometry(0.06, 0.2, 2, 5);
        parts.push(paint(g, crop.visual.produce, { position: [Math.cos(a) * 0.2, trunkH - 0.2 - (i % 2) * 0.12, Math.sin(a) * 0.2], rotation: [0.3, a, 0.4] }, 0.06, rng));
      }
    }
    return;
  }
  const trunkH = h * 0.45;
  parts.push(paint(new THREE.CylinderGeometry(0.1 * scale + 0.04, 0.16 * scale + 0.06, trunkH, 6), '#6a4a2e', { position: [0, trunkH / 2, 0] }, 0.06, rng));
  const canopyR = h * 0.32 + 0.15;
  const blobs: Array<[number, number, number, number]> = [[0, trunkH + canopyR * 0.7, 0, 1], [canopyR * 0.6, trunkH + canopyR * 0.5, 0.1, 0.75], [-canopyR * 0.55, trunkH + canopyR * 0.55, -0.1, 0.75], [0, trunkH + canopyR * 1.2, -canopyR * 0.3, 0.7]];
  for (const [x, y, z, k] of blobs) parts.push(paint(new THREE.IcosahedronGeometry(canopyR * k, 0), crop.visual.foliage, { position: [x, y, z] }, 0.14, rng));
  if (withProduce) {
    for (let i = 0; i < 10; i++) {
      const a = rng() * Math.PI * 2;
      const y = trunkH + canopyR * (0.3 + rng() * 0.9);
      parts.push(paint(new THREE.IcosahedronGeometry(crop.id === 'durian' ? 0.16 : 0.1, 0), crop.visual.produce, { position: [Math.cos(a) * canopyR * 0.95, y, Math.sin(a) * canopyR * 0.95] }));
    }
  }
}

/**
 * One hill of rice (v1.4): thin upright blades, taller as it grows; when ripe the blades turn
 * straw-gold and heavy panicles droop from the top.
 */
function riceClump(parts: Parts, crop: CropDefinition, stage: GrowthStage, rng: () => number): void {
  const scale = stage === 'seed' ? 0.22 : stage === 'sprout' ? 0.38 : stage === 'growing' ? 0.6 : stage === 'mature' ? 0.85 : 1;
  const ripe = stage === 'ready';
  const blades = stage === 'seed' ? 3 : stage === 'sprout' ? 5 : 8;
  const colour = ripe ? '#c8b448' : stage === 'mature' ? '#5f9e38' : crop.visual.foliage;
  const h = crop.visual.height * scale;
  for (let i = 0; i < blades; i++) {
    leaf(parts, colour, h * (0.75 + rng() * 0.35), 0.035, 1.25 + rng() * 0.2, (i / blades) * Math.PI * 2 + rng() * 0.5, 0, rng, 0.18);
  }
  if (!ripe) return;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + rng();
    const tip = { x: Math.cos(a) * 0.12, y: h * 0.86, z: Math.sin(a) * 0.12 };
    parts.push(paint(new THREE.CylinderGeometry(0.008, 0.01, h * 0.9, 3), '#b8a23e', { position: [tip.x / 2, h * 0.45, tip.z / 2], rotation: [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25] }));
    for (let k = 0; k < 5; k++) {
      const f = k / 4;
      parts.push(paint(new THREE.SphereGeometry(0.03, 4, 3), crop.visual.produce, { position: [tip.x * (1 + f * 1.3), tip.y - f * f * 0.22, tip.z * (1 + f * 1.3)], scale: [1, 1.5, 1] }));
    }
  }
}

function plant(parts: Parts, crop: CropDefinition, stage: GrowthStage, rng: () => number): void {
  if (stage === 'seed') return seedStage(parts, rng);
  if (stage === 'sprout') return sproutStage(parts, rng);
  const scale = stage === 'growing' ? 0.5 : stage === 'mature' ? 0.85 : 1;
  const produce = stage === 'ready';
  switch (crop.visual.archetype) {
    case 'stalk':
      return stalk(parts, crop, scale, produce, rng);
    case 'rosette':
      return rosette(parts, crop, scale, produce, rng);
    case 'root':
      return root(parts, crop, scale, produce, rng);
    case 'vine':
      return vine(parts, crop, scale, produce, rng);
    case 'tree':
      return tree(parts, crop, scale, produce, rng);
    case 'bush':
      return bush(parts, crop, scale, produce, rng);
  }
}

const OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-0.45, -0.45],
  [0.45, -0.45],
  [-0.45, 0.45],
  [0.45, 0.45],
];

/** Rice is planted in rows of hills, four by four in a paddy. */
const RICE_GRID = [-0.69, -0.23, 0.23, 0.69];

export function buildCropGeometry(crop: CropDefinition, stage: GrowthStage): THREE.BufferGeometry {
  const rng = createRng(crop.id.length * 131 + stage.length * 17);
  const all: Parts = [];
  if (crop.visual.archetype === 'paddy') {
    for (const ox of RICE_GRID) {
      for (const oz of RICE_GRID) {
        const parts: Parts = [];
        riceClump(parts, crop, stage, rng);
        const yaw = rng() * Math.PI * 2;
        for (const p of parts) {
          p.rotateY(yaw);
          p.translate(ox + (rng() - 0.5) * 0.06, 0, oz + (rng() - 0.5) * 0.06);
          all.push(p);
        }
      }
    }
    return mergeParts(all);
  }
  if (crop.visual.archetype === 'tree') {
    // One tree per slot; saplings use the small seed and sprout models, scaled up.
    plant(all, crop, stage, rng);
    if (stage === 'seed' || stage === 'sprout') for (const p of all) p.scale(2, 2, 2);
    return mergeParts(all);
  }
  for (const [ox, oz] of OFFSETS) {
    const parts: Parts = [];
    plant(parts, crop, stage, rng);
    const yaw = rng() * Math.PI * 2;
    for (const p of parts) {
      p.rotateY(yaw);
      p.translate(ox + (rng() - 0.5) * 0.1, 0, oz + (rng() - 0.5) * 0.1);
      all.push(p);
    }
  }
  return mergeParts(all);
}
