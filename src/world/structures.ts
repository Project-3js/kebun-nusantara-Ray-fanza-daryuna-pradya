import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { mergeParts, paint } from '../rendering/geometry';
import { createRng } from '../core/rng';
import type { Collider } from './colliders';
import { COMPOST_BIN_POS, FENCE, GATE_SIGN, HOUSE, SEED_CRATE_POS, WELL } from './layout';

const WOOD = '#8a5a34';
const WOOD_DARK = '#5e3b22';
const BAMBOO = '#c9ad6a';
const BAMBOO_WALL = '#e6cf98';
const THATCH = '#8c5a30';
const THATCH_LIGHT = '#a8703c';
const STONE = '#a09a8c';

/** Rumah panggung: a stilt house with a tiered thatched roof. */
function houseGeometry(): THREE.BufferGeometry {
  const rng = createRng(11);
  const parts: THREE.BufferGeometry[] = [];
  const w = HOUSE.width;
  const d = HOUSE.depth;
  for (const sx of [-1, 0, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(paint(new THREE.CylinderGeometry(0.13, 0.15, 1.1, 6), WOOD_DARK, { position: [sx * (w / 2 - 0.3), 0.55, sz * (d / 2 - 0.3)] }));
    }
  }
  parts.push(paint(new THREE.BoxGeometry(w + 0.6, 0.22, d + 1.4), WOOD, { position: [0, 1.15, 0.4] }, 0.05, rng));
  parts.push(paint(new THREE.BoxGeometry(w - 0.4, 2.0, d - 0.6), BAMBOO_WALL, { position: [0, 2.25, -0.1] }, 0.04, rng));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(paint(new THREE.BoxGeometry(0.22, 2.1, 0.22), WOOD_DARK, { position: [sx * (w / 2 - 0.2), 2.25, sz * (d / 2 - 0.4) - 0.1] }));
    }
  }
  // Door and windows on the front (+z) face.
  parts.push(paint(new THREE.BoxGeometry(0.95, 1.55, 0.08), WOOD_DARK, { position: [0, 2.0, d / 2 - 0.37] }));
  for (const sx of [-1, 1]) {
    parts.push(paint(new THREE.BoxGeometry(0.85, 0.7, 0.08), '#3a2a1c', { position: [sx * 1.55, 2.45, d / 2 - 0.37] }));
    parts.push(paint(new THREE.BoxGeometry(0.4, 0.78, 0.06), WOOD, { position: [sx * 1.55 - 0.66, 2.45, d / 2 - 0.33], rotation: [0, sx * 0.5, 0] }));
  }
  // Veranda railing.
  parts.push(paint(new THREE.BoxGeometry(w + 0.5, 0.08, 0.08), WOOD_DARK, { position: [0, 1.75, d / 2 + 1.0] }));
  for (let i = -3; i <= 3; i++) {
    if (Math.abs(i) < 1) continue;
    parts.push(paint(new THREE.BoxGeometry(0.08, 0.55, 0.08), WOOD_DARK, { position: [i * 0.85, 1.5, d / 2 + 1.0] }));
  }
  // Steps down to the path.
  for (let s = 0; s < 4; s++) {
    parts.push(paint(new THREE.BoxGeometry(1.2, 0.12, 0.38), WOOD, { position: [0, 0.98 - s * 0.26, d / 2 + 1.35 + s * 0.36] }));
  }
  // Two-tier roof in the spirit of a joglo.
  parts.push(paint(new THREE.ConeGeometry(4.6, 1.5, 4, 1), THATCH, { position: [0, 3.95, -0.05], rotation: [0, Math.PI / 4, 0], scale: [1.08, 1, 0.92] }, 0.06, rng));
  parts.push(paint(new THREE.ConeGeometry(2.5, 2.0, 4, 1), THATCH_LIGHT, { position: [0, 5.2, -0.05], rotation: [0, Math.PI / 4, 0], scale: [1.1, 1, 0.9] }, 0.06, rng));
  parts.push(paint(new THREE.BoxGeometry(0.12, 0.6, 0.12), WOOD_DARK, { position: [0, 6.35, -0.05] }));
  return mergeParts(parts);
}

function wellGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(new THREE.CylinderGeometry(0.95, 1.05, 0.85, 10, 1, true), STONE, { position: [0, 0.42, 0] }, 0.08, createRng(3)));
  parts.push(paint(new THREE.TorusGeometry(0.95, 0.12, 5, 12), '#8f897c', { position: [0, 0.86, 0], rotation: [Math.PI / 2, 0, 0] }));
  parts.push(paint(new THREE.CircleGeometry(0.88, 10), '#3e7f99', { position: [0, 0.55, 0], rotation: [-Math.PI / 2, 0, 0] }));
  for (const sx of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.14, 1.9, 0.14), WOOD_DARK, { position: [sx * 0.9, 0.95, 0] }));
  parts.push(paint(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 6), WOOD, { position: [0, 1.6, 0], rotation: [0, 0, Math.PI / 2] }));
  parts.push(paint(new THREE.ConeGeometry(1.45, 0.75, 4), THATCH, { position: [0, 2.25, 0], rotation: [0, Math.PI / 4, 0] }));
  parts.push(paint(new THREE.CylinderGeometry(0.17, 0.13, 0.28, 7), WOOD, { position: [0.25, 1.15, 0] }));
  return mergeParts(parts);
}

function seedCrateGeometry(): THREE.BufferGeometry {
  const rng = createRng(5);
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(new THREE.BoxGeometry(1.1, 0.7, 0.8), WOOD, { position: [0, 0.35, 0] }, 0.08, rng));
  for (const y of [0.15, 0.55]) parts.push(paint(new THREE.BoxGeometry(1.14, 0.08, 0.84), WOOD_DARK, { position: [0, y, 0] }));
  parts.push(paint(new THREE.IcosahedronGeometry(0.38, 0), '#d9c08a', { position: [-0.18, 0.9, 0], scale: [1, 0.8, 0.9] }, 0.1, rng));
  parts.push(paint(new THREE.IcosahedronGeometry(0.3, 0), '#cfb47a', { position: [0.26, 0.86, 0.05], scale: [1, 0.8, 0.9] }, 0.1, rng));
  for (let i = 0; i < 6; i++) {
    parts.push(paint(new THREE.SphereGeometry(0.06, 5, 4), '#f2c230', { position: [-0.25 + i * 0.09, 1.08 - (i % 2) * 0.04, 0.02] }));
  }
  // Signpost with a sprout symbol so the crate reads as "seeds" from a distance.
  parts.push(paint(new THREE.BoxGeometry(0.08, 1.4, 0.08), WOOD_DARK, { position: [0.62, 0.7, -0.32] }));
  parts.push(paint(new THREE.BoxGeometry(0.62, 0.42, 0.06), '#f6e7c1', { position: [0.62, 1.35, -0.28] }));
  parts.push(paint(new THREE.ConeGeometry(0.09, 0.22, 4), '#4e9a47', { position: [0.55, 1.37, -0.24], rotation: [0, 0, 0.7] }));
  parts.push(paint(new THREE.ConeGeometry(0.09, 0.22, 4), '#4e9a47', { position: [0.69, 1.37, -0.24], rotation: [0, 0, -0.7] }));
  return mergeParts(parts);
}

function compostBinGeometry(): THREE.BufferGeometry {
  const rng = createRng(9);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const y = 0.12 + i * 0.22;
    parts.push(paint(new THREE.BoxGeometry(1.25, 0.16, 0.08), i % 2 ? WOOD : WOOD_DARK, { position: [0, y, 0.6] }));
    parts.push(paint(new THREE.BoxGeometry(1.25, 0.16, 0.08), i % 2 ? WOOD : WOOD_DARK, { position: [0, y, -0.6] }));
    parts.push(paint(new THREE.BoxGeometry(0.08, 0.16, 1.25), i % 2 ? WOOD_DARK : WOOD, { position: [0.6, y, 0] }));
    parts.push(paint(new THREE.BoxGeometry(0.08, 0.16, 1.25), i % 2 ? WOOD_DARK : WOOD, { position: [-0.6, y, 0] }));
  }
  parts.push(paint(new THREE.IcosahedronGeometry(0.62, 1), '#4a3423', { position: [0, 0.55, 0], scale: [1, 0.55, 1] }, 0.12, rng));
  parts.push(paint(new THREE.IcosahedronGeometry(0.16, 0), '#6aa83e', { position: [0.18, 0.86, 0.1] }));
  parts.push(paint(new THREE.IcosahedronGeometry(0.12, 0), '#e0a83a', { position: [-0.2, 0.84, -0.12] }));
  return mergeParts(parts);
}

function fenceGeometry(): { geometry: THREE.BufferGeometry; colliders: Collider[] } {
  const rng = createRng(21);
  const parts: THREE.BufferGeometry[] = [];
  const colliders: Collider[] = [];
  const runs: Array<[number, number, number, number]> = [
    [FENCE.minX, FENCE.minZ, FENCE.gateMinX, FENCE.minZ],
    [FENCE.gateMaxX, FENCE.minZ, FENCE.maxX, FENCE.minZ],
    [FENCE.maxX, FENCE.minZ, FENCE.maxX, FENCE.maxZ],
    [FENCE.maxX, FENCE.maxZ, FENCE.minX, FENCE.maxZ],
    [FENCE.minX, FENCE.maxZ, FENCE.minX, FENCE.minZ],
  ];
  for (const [ax, az, bx, bz] of runs) {
    const len = Math.hypot(bx - ax, bz - az);
    const posts = Math.max(2, Math.round(len / 1.3) + 1);
    const angle = Math.atan2(bx - ax, bz - az);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      const h = 0.95 + (rng() - 0.5) * 0.12;
      parts.push(paint(new THREE.CylinderGeometry(0.07, 0.08, h, 6), BAMBOO, { position: [ax + (bx - ax) * t, h / 2, az + (bz - az) * t] }, 0.08, rng));
    }
    for (const y of [0.4, 0.75]) {
      parts.push(paint(new THREE.CylinderGeometry(0.045, 0.045, len, 5), '#b8995a', {
        position: [(ax + bx) / 2, y, (az + bz) / 2],
        rotation: [Math.PI / 2, 0, 0],
      }, 0.05, rng));
      // Rotate the rail around Y to follow the run.
      const rail = parts[parts.length - 1]!;
      rail.translate(-(ax + bx) / 2, -y, -(az + bz) / 2);
      rail.rotateY(angle);
      rail.translate((ax + bx) / 2, y, (az + bz) / 2);
    }
    colliders.push({ kind: 'segment', ax, az, bx, bz, r: 0.12 });
  }
  return { geometry: mergeParts(parts), colliders };
}

function gateSignGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.12, 0.14, 2.6, 6), WOOD_DARK, { position: [sx * 1.6, 1.3, 0] }));
  parts.push(paint(new THREE.BoxGeometry(3.8, 0.2, 0.2), WOOD, { position: [0, 2.55, 0] }));
  parts.push(paint(new THREE.BoxGeometry(2.2, 0.55, 0.08), '#f2e3bc', { position: [0, 2.05, 0.08] }));
  for (let i = 0; i < 5; i++) parts.push(paint(new THREE.BoxGeometry(0.1, 1.1, 0.1), BAMBOO, { position: [-1.2 + i * 0.6, 0.55, 0], rotation: [0, 0, i % 2 ? 0.08 : -0.08] }));
  parts.push(paint(new THREE.BoxGeometry(3.0, 0.08, 0.08), BAMBOO, { position: [0, 0.75, 0] }));
  return mergeParts(parts);
}

export interface StructureSet {
  group: THREE.Group;
  colliders: Collider[];
  /** Large meshes the camera should not pass through. */
  cameraOccluders: THREE.Object3D[];
  seedCrate: THREE.Mesh;
  compostBin: THREE.Mesh;
}

export function buildStructures(cache: AssetCache): StructureSet {
  const group = new THREE.Group();
  group.name = 'structures';
  const mat = cache.lowPoly;
  const place = (key: string, build: () => THREE.BufferGeometry, x: number, z: number, rotY = 0, shadow = true): THREE.Mesh => {
    const mesh = new THREE.Mesh(cache.geometry(key, build), mat);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.name = key;
    group.add(mesh);
    return mesh;
  };

  const house = place('prop:house', houseGeometry, HOUSE.x, HOUSE.z);
  place('prop:well', wellGeometry, WELL.x, WELL.z, 0.4);
  const seedCrate = place('prop:seed-crate', seedCrateGeometry, SEED_CRATE_POS.x, SEED_CRATE_POS.z, 0.25);
  const compostBin = place('prop:compost-bin', compostBinGeometry, COMPOST_BIN_POS.x, COMPOST_BIN_POS.z, -0.1);
  place('prop:gate-sign', gateSignGeometry, GATE_SIGN.x, GATE_SIGN.z, 0.9);
  const fence = fenceGeometry();
  const fenceMesh = new THREE.Mesh(cache.geometry('prop:fence', () => fence.geometry), mat);
  fenceMesh.castShadow = true;
  fenceMesh.receiveShadow = true;
  group.add(fenceMesh);

  const colliders: Collider[] = [
    { kind: 'box', minX: HOUSE.x - HOUSE.width / 2 - 0.3, maxX: HOUSE.x + HOUSE.width / 2 + 0.3, minZ: HOUSE.z - HOUSE.depth / 2 - 0.2, maxZ: HOUSE.z + HOUSE.depth / 2 + 1.0 },
    { kind: 'circle', x: WELL.x, z: WELL.z, r: 1.15 },
    { kind: 'circle', x: SEED_CRATE_POS.x, z: SEED_CRATE_POS.z, r: 0.7 },
    { kind: 'box', minX: COMPOST_BIN_POS.x - 0.68, maxX: COMPOST_BIN_POS.x + 0.68, minZ: COMPOST_BIN_POS.z - 0.68, maxZ: COMPOST_BIN_POS.z + 0.68 },
    { kind: 'segment', ax: GATE_SIGN.x - 1.4, az: GATE_SIGN.z + 1.0, bx: GATE_SIGN.x + 1.4, bz: GATE_SIGN.z - 1.0, r: 0.3 },
    ...fence.colliders,
  ];

  return { group, colliders, cameraOccluders: [house], seedCrate, compostBin };
}
