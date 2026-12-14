import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { mergeParts } from '../../rendering/geometry';
import type { LocalCollider, WalkInDefinition } from '../walkIn';
import { C, baleBale, box, cangkul, capingOnWall, cyl, gable, kendi, roomWallColliders, roomWalls, saddleRoofZ, table, tikar, windowOnFront, type Parts } from './kit';

/**
 * The pondok pekerja (v1.5): the workers' bamboo hut on a low wooden floor, with a thatched
 * saddle roof. Inside: two bale-bale with mats and a wide mat on the floor where workers who
 * have no job rest, a kendi of water on a low table, hoes and caping on the wall, and the
 * task board where the worker hut's panel opens.
 *
 * Local frame: the door faces +z (world +x, the site is turned a quarter). The back stays
 * at z −1.75 (world x −19.35), clear of Bu Ratna's walk along x −20.
 */

const F = 0.2;
export const HUT_LAYOUT = {
  floorY: F,
  platform: { minX: -2.34, maxX: 2.34, minZ: -1.49, maxZ: 1.35 },
  steps: { x: 0, halfW: 0.6, topZ: 1.35, bottomZ: 1.8 },
  room: { minX: -2.4, maxX: 2.4, minZ: -1.55, maxZ: 1.35 },
  cutY: 0.95,
} as const;
const ROOM = HUT_LAYOUT.room;
const DOOR = { x: 0, halfW: 0.55, top: F + 1.85 };
const CUT = F + HUT_LAYOUT.cutY;
const WALL_TOP = F + 2.0;
const RIDGE = F + 3.2;

const BALE_W = 0.95;
const BALE_L = 1.9;
const BALE_H = 0.42;
/** The two bale-bale stand along the side walls, the floor mat between them at the back. */
const BALES = [
  { x: ROOM.minX + 0.1 + BALE_W / 2, z: -0.5 },
  { x: ROOM.maxX - 0.1 - BALE_W / 2, z: -0.5 },
];
const MAT = { x: 0, z: -1.05, w: 2.1, d: 0.8 };
const BOARD = { x: -1.05, z: ROOM.maxZ - 0.08 };
const KENDI_TABLE = { x: 1.0, z: 0.95 };

/**
 * Where workers with no job rest, lying down (local): the feet, the height of the body above
 * the hut's floor, and the body's direction from head to feet. The two bale-bale first, then
 * the floor mat (two side by side), one for each of the four workers there can be.
 */
export const REST_SPOTS: ReadonlyArray<{ x: number; z: number; lift: number; yaw: number }> = [
  { x: BALES[0]!.x, z: BALES[0]!.z + BALE_L / 2 - 0.15, lift: BALE_H + 0.27, yaw: 0 },
  { x: BALES[1]!.x, z: BALES[1]!.z + BALE_L / 2 - 0.15, lift: BALE_H + 0.27, yaw: 0 },
  { x: MAT.x + 0.82, z: MAT.z - 0.2, lift: 0.24, yaw: Math.PI / 2 },
  { x: MAT.x - 0.82, z: MAT.z + 0.22, lift: 0.24, yaw: -Math.PI / 2 },
];

function base(): THREE.BufferGeometry {
  const rng = createRng(601);
  const parts: Parts = [];
  // A low wooden floor on short posts, and two steps up to the door.
  for (const x of [ROOM.minX + 0.15, 0, ROOM.maxX - 0.15]) for (const z of [ROOM.minZ + 0.15, ROOM.maxZ - 0.15]) box(parts, 0.18, F, 0.18, C.woodDark, [x, F / 2, z], undefined, 0);
  box(parts, ROOM.maxX - ROOM.minX, 0.08, ROOM.maxZ - ROOM.minZ, C.wood, [0, F - 0.04, (ROOM.minZ + ROOM.maxZ) / 2], undefined, 0.05, rng);
  const s = HUT_LAYOUT.steps;
  box(parts, s.halfW * 2, F * 0.5, (s.bottomZ - s.topZ) * 0.55, C.wood, [s.x, F * 0.25, s.bottomZ - (s.bottomZ - s.topZ) * 0.275]);
  box(parts, s.halfW * 2, F * 0.95, (s.bottomZ - s.topZ) * 0.5, C.wood, [s.x, F * 0.475, s.topZ + (s.bottomZ - s.topZ) * 0.25]);
  // Woven bamboo walls (gedek) with a timber frame.
  roomWalls(parts, ROOM, F - 0.01, CUT, DOOR, C.bambooWall, 0.08, 0.16, '#d9bf86');
  for (const x of [ROOM.minX + 0.05, ROOM.maxX - 0.05]) for (const z of [ROOM.minZ + 0.05, ROOM.maxZ - 0.05]) box(parts, 0.13, CUT - F + 0.02, 0.13, C.woodDark, [x, (F + CUT) / 2, z], undefined, 0);
  for (const sx of [-1, 1]) box(parts, 0.08, CUT - F, 0.12, C.woodDark, [sx * (DOOR.halfW + 0.04), (F + CUT) / 2, ROOM.maxZ - 0.04], undefined, 0);
  // A bench outside by the door, where workers sit in the evening.
  box(parts, 1.1, 0.07, 0.32, C.wood, [-1.3, 0.45, ROOM.maxZ + 0.3]);
  for (const sx of [-1, 1]) box(parts, 0.07, 0.45, 0.28, C.woodDark, [-1.3 + sx * 0.45, 0.22, ROOM.maxZ + 0.3], undefined, 0);
  return mergeParts(parts);
}

function upper(): THREE.BufferGeometry {
  const parts: Parts = [];
  roomWalls(parts, ROOM, CUT, WALL_TOP, DOOR, C.bambooWall, 0.08, 0.16, '#d9bf86');
  for (const x of [ROOM.minX + 0.05, ROOM.maxX - 0.05]) for (const z of [ROOM.minZ + 0.05, ROOM.maxZ - 0.05]) box(parts, 0.13, WALL_TOP - CUT + 0.08, 0.13, C.woodDark, [x, (CUT + WALL_TOP) / 2 + 0.04, z], undefined, 0);
  for (const sx of [-1, 1]) box(parts, 0.08, DOOR.top - CUT, 0.12, C.woodDark, [sx * (DOOR.halfW + 0.04), (CUT + DOOR.top) / 2, ROOM.maxZ - 0.04], undefined, 0);
  windowOnFront(parts, 1.45, F + 1.4, ROOM.maxZ + 0.01, 0.7, 0.5);
  windowOnFront(parts, -1.45, F + 1.4, ROOM.maxZ + 0.01, 0.7, 0.5);
  gable(parts, ROOM.maxX, ROOM.maxZ - 0.04, WALL_TOP, RIDGE - 0.2, '#d9bf86');
  gable(parts, ROOM.maxX, ROOM.minZ + 0.04, WALL_TOP, RIDGE - 0.2, '#d9bf86');
  for (const z of [ROOM.minZ + 0.25, ROOM.maxZ - 0.25]) box(parts, ROOM.maxX - ROOM.minX, 0.1, 0.1, C.woodDark, [0, WALL_TOP + 0.02, z], undefined, 0);
  // The door leaf, open against the inside of the front wall.
  box(parts, 0.05, DOOR.top - F - 0.04, 0.95, C.woodDark, [DOOR.halfW + 0.06, (F + DOOR.top) / 2, ROOM.maxZ - 0.6], undefined, 0);
  return mergeParts(parts);
}

function roof(): THREE.BufferGeometry {
  const parts: Parts = [];
  saddleRoofZ(parts, 2.75, -1.75, 1.65, F + 1.75, RIDGE, C.thatchLight, C.thatch, createRng(602));
  return mergeParts(parts);
}

function interior(): THREE.BufferGeometry {
  const parts: Parts = [];
  for (const b of BALES) {
    // Laid along z: its slats run across, the mat on top.
    const g: Parts = [];
    baleBale(g, 0, 0, BALE_L, BALE_W, BALE_H, F);
    const merged = mergeParts(g);
    merged.rotateY(Math.PI / 2);
    merged.translate(b.x, 0, b.z);
    parts.push(merged);
    tikar(parts, b.x, F + BALE_H + 0.045, b.z, BALE_W - 0.12, BALE_L - 0.15);
    // A rolled pillow at the head end (back).
    cyl(parts, 0.08, 0.08, BALE_W - 0.3, '#e8dcc0', [b.x, F + BALE_H + 0.13, b.z - BALE_L / 2 + 0.2], [0, 0, Math.PI / 2], 7);
  }
  tikar(parts, MAT.x, F, MAT.z, MAT.w, MAT.d, '#bfa060');
  // The task board on the front wall: notes for each worker's job.
  // (Kept below the line where the walls fade, so it never hides the farmer from the camera.)
  box(parts, 0.85, 0.48, 0.04, C.wood, [BOARD.x, F + 0.69, BOARD.z], undefined, 0.04);
  const notes = ['#fff7e3', '#f6e7c1', '#fff7e3', '#f2e3bc'];
  notes.forEach((c, i) => box(parts, 0.17, 0.17, 0.012, c, [BOARD.x - 0.29 + i * 0.19, F + 0.71 + (i % 2) * 0.05, BOARD.z - 0.03], [0, 0, ((i * 7) % 3) * 0.05 - 0.05], 0));
  // A low table with the kendi and two glasses, and a lamp.
  table(parts, KENDI_TABLE.x, KENDI_TABLE.z, 0.6, 0.4, 0.4, F);
  kendi(parts, KENDI_TABLE.x - 0.12, F + 0.43, KENDI_TABLE.z);
  for (const dx of [0.12, 0.22]) cyl(parts, 0.03, 0.025, 0.08, '#d8e6e8', [KENDI_TABLE.x + dx, F + 0.47, KENDI_TABLE.z + 0.05], undefined, 6);
  // Hoes leaning on the left wall, caping on pegs above them.
  cangkul(parts, ROOM.minX + 0.2, 0.75, -0.12, Math.PI / 2, F);
  cangkul(parts, ROOM.minX + 0.2, 0.95, -0.15, Math.PI / 2, F);
  capingOnWall(parts, ROOM.minX + 0.09, F + 0.68, 0.3, 'x');
  capingOnWall(parts, ROOM.minX + 0.09, F + 0.68, 1.1, 'x');
  // Workers' bags hung by the bales.
  for (const b of BALES) box(parts, 0.25, 0.3, 0.1, '#7a5a3a', [b.x, F + 0.75, ROOM.minZ + 0.1], undefined, 0.06);
  return mergeParts(parts);
}

function colliders(): LocalCollider[] {
  const s = HUT_LAYOUT.steps;
  return [
    ...roomWallColliders(ROOM, DOOR, 0.08),
    // The floor's edge outside the walls is low, but the steps' sides and the bench are solid.
    { kind: 'segment', ax: s.x - s.halfW, az: ROOM.maxZ, bx: s.x - s.halfW, bz: s.bottomZ },
    { kind: 'segment', ax: s.x + s.halfW, az: ROOM.maxZ, bx: s.x + s.halfW, bz: s.bottomZ },
    { kind: 'box', minX: -1.87, maxX: -0.73, minZ: ROOM.maxZ + 0.12, maxZ: ROOM.maxZ + 0.48 },
    // Bales, the floor mat where workers rest, the kendi table, the hoes.
    ...BALES.map((b): LocalCollider => ({ kind: 'box', minX: b.x - BALE_W / 2 - 0.02, maxX: b.x + BALE_W / 2 + 0.02, minZ: b.z - BALE_L / 2 - 0.02, maxZ: b.z + BALE_L / 2 + 0.02 })),
    { kind: 'box', minX: MAT.x - MAT.w / 2, maxX: MAT.x + MAT.w / 2, minZ: ROOM.minZ, maxZ: MAT.z + MAT.d / 2 },
    { kind: 'box', minX: KENDI_TABLE.x - 0.32, maxX: KENDI_TABLE.x + 0.32, minZ: KENDI_TABLE.z - 0.22, maxZ: ROOM.maxZ },
    { kind: 'box', minX: ROOM.minX, maxX: ROOM.minX + 0.4, minZ: 0.55, maxZ: 1.15 },
  ];
}

export const HUT_BUILDING: WalkInDefinition = {
  id: 'worker-hut',
  layout: HUT_LAYOUT,
  base,
  upper,
  roof,
  interior,
  colliders,
  interiorTarget: { x: -0.6, z: 0.5, reach: 2.0 },
};

export const HUT_TOP = RIDGE + 0.8;
