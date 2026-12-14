import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { getNpc } from '../config/npcs';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import type { Collider } from './colliders';
import { terrainHeight } from './terrain';
import { Frame, toWorldColliders, type LocalCollider } from './walkIn';

/**
 * Warung Mbok Ijah (v1.6): a little food stall under a blue tarp, with a table and a glass
 * case of gorengan, a charcoal stove with a wok, a kerupuk tin and a long bench for customers.
 * It stands on the spot Mbok Ijah always stood on, inside the circle around it where nothing
 * could ever be built (structures/placement.ts: 1.5 m round each villager's home), so no
 * building a player placed is in the way.
 *
 * Local frame: +z is the front (where customers sit), Mbok Ijah stands behind the table.
 */

const HOME = getNpc('mbok-ijah')!.home;
export const WARUNG_FRAME = new Frame(HOME.x, HOME.z, 0, HOME.facing);
/** Everything stays within this distance of the spot (the no-build circle is 1.5 m). */
export const WARUNG_RADIUS = 1.42;

const POLE = 0.9;
const ROOF_HALF = 0.97;
/** Bench seats (local x) and where the bench is (local z of the seat's centre). */
export const WARUNG_SEATS_X = [-0.54, 0, 0.54] as const;
export const WARUNG_SEAT_Z = 0.76;
export const WARUNG_BENCH_TOP = 0.445;
/** Where Mbok Ijah stands to cook (local). */
export const WARUNG_COOK = { x: 0, z: -0.66 };

const WOOD = '#8a5a34';
const WOOD_DARK = '#5e3b22';
const BAMBOO = '#c9ad6a';
const TARP = '#2f6fb0';

function warungGeometry(): THREE.BufferGeometry {
  const rng = createRng(1601);
  const parts: THREE.BufferGeometry[] = [];
  // Bamboo poles and the tarp roof, sloping down to the back.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.045, 0.05, 2.12, 6), BAMBOO, { position: [sx * POLE, 1.06, sz * POLE] }, 0.05, rng));
  parts.push(paint(new THREE.BoxGeometry(ROOF_HALF * 2, 0.04, ROOF_HALF * 2), TARP, { position: [0, 2.1, 0], rotation: [0.1, 0, 0] }, 0.04, rng));
  for (const sz of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(ROOF_HALF * 2, 0.05, 0.05), BAMBOO, { position: [0, 2.06 - sz * 0.09, sz * POLE] }));
  // The table, its lower shelf and legs.
  parts.push(paint(new THREE.BoxGeometry(1.26, 0.05, 0.56), WOOD, { position: [0, 0.78, 0] }, 0.05, rng));
  parts.push(paint(new THREE.BoxGeometry(1.16, 0.03, 0.46), WOOD_DARK, { position: [0, 0.3, 0] }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.05, 0.78, 0.05), WOOD_DARK, { position: [sx * 0.58, 0.39, sz * 0.23] }));
  // A front panel with the warung's colours.
  parts.push(paint(new THREE.BoxGeometry(1.2, 0.36, 0.02), '#e9c45a', { position: [0, 0.55, 0.27] }));
  parts.push(paint(new THREE.BoxGeometry(1.2, 0.06, 0.025), '#c7442e', { position: [0, 0.66, 0.275] }));
  // The glass case of gorengan.
  parts.push(paint(new THREE.BoxGeometry(0.62, 0.3, 0.34), '#d9eef2', { position: [-0.22, 0.96, 0.02] }));
  parts.push(paint(new THREE.BoxGeometry(0.64, 0.03, 0.36), WOOD_DARK, { position: [-0.22, 1.12, 0.02] }));
  for (let k = 0; k < 7; k++) parts.push(paint(new THREE.IcosahedronGeometry(0.045, 0), k % 3 === 0 ? '#c9822f' : '#e0a243', { position: [-0.45 + k * 0.075, 0.86, 0.02 + (rng() - 0.5) * 0.15], scale: [1.3, 0.7, 1] }));
  // The charcoal stove (anglo) with glowing coals and a wok.
  parts.push(paint(new THREE.CylinderGeometry(0.13, 0.1, 0.13, 8), '#a5562f', { position: [0.38, 0.87, 0] }));
  parts.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 8), '#f07a2a', { position: [0.38, 0.94, 0] }));
  parts.push(paint(new THREE.SphereGeometry(0.16, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#3a3a3c', { position: [0.38, 1.08, 0] }));
  parts.push(paint(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4), WOOD_DARK, { position: [0.55, 1.1, 0], rotation: [0, 0, 1.2] }));
  // The kerupuk tin: glass with a blue lid, full of crackers.
  parts.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.28, 10), '#f4ead0', { position: [-0.56, 0.95, -0.1] }));
  parts.push(paint(new THREE.CylinderGeometry(0.105, 0.105, 0.05, 10), '#2f6fb0', { position: [-0.56, 1.11, -0.1] }));
  // A stack of plates and a jug of tea.
  parts.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10), '#f6f2e8', { position: [0.12, 0.83, 0.12] }));
  parts.push(paint(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 8), '#8c5a30', { position: [0.15, 0.89, -0.14] }));
  // The long bench for customers.
  parts.push(paint(new THREE.BoxGeometry(1.64, 0.05, 0.28), WOOD, { position: [0, WARUNG_BENCH_TOP - 0.025, WARUNG_SEAT_Z] }, 0.05, rng));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.05, 0.42, 0.05), WOOD_DARK, { position: [sx * 0.74, 0.21, WARUNG_SEAT_Z + sz * 0.1] }));
  // A water drum by the back pole.
  parts.push(paint(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 10), '#3a7d8c', { position: [-0.62, 0.21, -0.68] }));
  return mergeParts(parts);
}

function localColliders(): LocalCollider[] {
  return [
    { kind: 'box', minX: -0.64, maxX: 0.64, minZ: -0.29, maxZ: 0.29 },
    { kind: 'box', minX: -0.83, maxX: 0.83, minZ: WARUNG_SEAT_Z - 0.16, maxZ: WARUNG_SEAT_Z + 0.16 },
    { kind: 'circle', x: -0.62, z: -0.68, r: 0.16 },
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ kind: 'circle' as const, x: sx * POLE, z: sz * POLE, r: 0.06 }))),
  ];
}

/** The warung as villagers meet it: table, bench, drum and poles (Mbok Ijah stands among them). */
export function warungColliders(): Collider[] {
  return toWorldColliders(WARUNG_FRAME, localColliders());
}

/**
 * The warung as the farmer meets it: one block under the tarp (like the market stall), so the
 * farmer stays out from under the roof, where the camera couldn't see them.
 */
export function warungPlayerColliders(): Collider[] {
  return toWorldColliders(WARUNG_FRAME, [{ kind: 'box', minX: -0.98, maxX: 0.98, minZ: -0.98, maxZ: WARUNG_SEAT_Z + 0.17 }]);
}

export function buildWarung(cache: AssetCache): THREE.Mesh {
  const mesh = new THREE.Mesh(cache.geometry('world:warung', warungGeometry), cache.lowPoly);
  mesh.name = 'warung';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(WARUNG_FRAME.x, terrainHeight(WARUNG_FRAME.x, WARUNG_FRAME.z), WARUNG_FRAME.z);
  mesh.rotation.y = WARUNG_FRAME.rotY;
  return mesh;
}
