import * as THREE from 'three';
import type { AssetCache } from '../../assets/AssetCache';
import { createRng } from '../../core/rng';
import { mergeParts } from '../../rendering/geometry';
import type { LocalCollider, WalkInDefinition } from '../walkIn';
import { BARN_SLOTS, type BarnStock } from './stock';
import {
  C,
  basketGeometry,
  box,
  cornBunchGeometry,
  cyl,
  gable,
  heapGeometry,
  platformRimColliders,
  roomWallColliders,
  roomWalls,
  sackGeometry,
  saddleRoofZ,
  shelves,
  stepsGeometry,
  stilt,
  tampahGeometry,
  windowOnSide,
  type Parts,
} from './kit';

/**
 * The lumbung (v1.5): a rice barn on stilts with rat guards, a small porch and steps, and a
 * steep thatched saddle roof. Inside, along the back wall, a para-para (bamboo rack) holds
 * baskets; gabah and beras sacks are piled on the left, corn hangs on the right wall. All of
 * it follows what is stored in the barn.
 *
 * Local frame: the front door faces +z (world +x, the site is turned a quarter). The old
 * barn stood within x ±1.7, z ±1.3; the new one reaches x ±2.45 and from z −2.95 (roof) to
 * the foot of the steps at z 2.1, inside the ±3 m square where nothing could be built.
 */

export const BARN_FLOOR = 1.0;
const F = BARN_FLOOR;
export const BARN_LAYOUT = {
  floorY: F,
  platform: { minX: -2.45, maxX: 2.45, minZ: -2.55, maxZ: 0.95 },
  steps: { x: 0, halfW: 0.55, topZ: 0.95, bottomZ: 2.0 },
  room: { minX: -2.35, maxX: 2.35, minZ: -2.45, maxZ: 0.3 },
  cutY: 0.95,
} as const;
const ROOM = BARN_LAYOUT.room;
const DOOR = { x: 0, halfW: 0.55, top: F + 1.85 };
const WALL_TOP = F + 2.0;
const CUT = F + BARN_LAYOUT.cutY;
const RIDGE = F + 4.0;
const EAVE = F + 1.75;
const ROOF_HALF = 2.8;
const ROOF_BACK = -2.85;
const ROOF_FRONT = 1.25;

/** Where sacks, corn bunches and baskets go (local, on the floor or on the rack). */
const SACK_SLOTS: Array<[number, number, number]> = [];
for (const layer of [0, 1]) for (const z of [-1.5, -1.0, -0.5]) for (const x of [-1.98, -1.62]) SACK_SLOTS.push([x + layer * 0.04, F + layer * 0.47, z + layer * 0.06]);
const CORN_SLOTS = Array.from({ length: BARN_SLOTS.corn }, (_, i) => [2.16, F + 0.86, -1.68 + i * 0.235] as [number, number, number]);
const BASKET_SLOTS: Array<[number, number, number]> = [];
for (const tier of [0, 1]) for (const x of [-1.65, -0.55, 0.55, 1.65]) BASKET_SLOTS.push([x, F + 0.37 + tier * 0.45, -2.08]);

function base(): THREE.BufferGeometry {
  const rng = createRng(301);
  const parts: Parts = [];
  const P = BARN_LAYOUT.platform;
  for (const x of [-2.25, 0, 2.25]) for (const z of [-2.35, -0.8, 0.75]) stilt(parts, x, z, F - 0.08);
  box(parts, P.maxX - P.minX, 0.16, P.maxZ - P.minZ, C.wood, [0, F - 0.08, (P.minZ + P.maxZ) / 2], undefined, 0.05, rng);
  // Floor boards inside, a little lighter.
  box(parts, ROOM.maxX - ROOM.minX - 0.2, 0.012, ROOM.maxZ - ROOM.minZ - 0.2, C.woodLight, [0, F + 0.006, (ROOM.minZ + ROOM.maxZ) / 2], undefined, 0.06, rng);
  roomWalls(parts, ROOM, F - 0.01, CUT, DOOR, C.plank, 0.1, 0.24, C.plankDark);
  // Corner posts (their upper part fades with the walls).
  for (const x of [ROOM.minX + 0.06, ROOM.maxX - 0.06]) for (const z of [ROOM.minZ + 0.06, ROOM.maxZ - 0.06]) box(parts, 0.16, CUT - F + 0.02, 0.16, C.woodDark, [x, (F + CUT) / 2, z], undefined, 0);
  for (const sx of [-1, 1]) box(parts, 0.09, CUT - F, 0.14, C.woodDark, [sx * (DOOR.halfW + 0.04), (F + CUT) / 2, ROOM.maxZ - 0.05], undefined, 0);
  // Porch railings on both sides, and the steps.
  for (const sx of [-1, 1]) {
    box(parts, 0.07, 0.07, P.maxZ - ROOM.maxZ, C.woodDark, [sx * (P.maxX - 0.05), F + 0.5, (ROOM.maxZ + P.maxZ) / 2], undefined, 0);
    box(parts, 0.08, 0.52, 0.08, C.woodDark, [sx * (P.maxX - 0.05), F + 0.25, P.maxZ - 0.05], undefined, 0);
    box(parts, P.maxX - 0.05 - (BARN_LAYOUT.steps.halfW + 0.05), 0.07, 0.07, C.woodDark, [sx * ((P.maxX - 0.05 + BARN_LAYOUT.steps.halfW + 0.05) / 2), F + 0.5, P.maxZ - 0.05], undefined, 0);
    box(parts, 0.08, 0.55, 0.08, C.woodDark, [sx * (BARN_LAYOUT.steps.halfW + 0.05), F + 0.27, P.maxZ - 0.05], undefined, 0);
  }
  stepsGeometry(parts, BARN_LAYOUT.steps, F, C.wood);
  return mergeParts(parts);
}

function upper(): THREE.BufferGeometry {
  const parts: Parts = [];
  roomWalls(parts, ROOM, CUT, WALL_TOP, DOOR, C.plank, 0.1, 0.24, C.plankDark);
  for (const x of [ROOM.minX + 0.06, ROOM.maxX - 0.06]) for (const z of [ROOM.minZ + 0.06, ROOM.maxZ - 0.06]) box(parts, 0.16, WALL_TOP - CUT + 0.1, 0.16, C.woodDark, [x, (CUT + WALL_TOP) / 2 + 0.05, z], undefined, 0);
  for (const sx of [-1, 1]) box(parts, 0.09, DOOR.top - CUT, 0.14, C.woodDark, [sx * (DOOR.halfW + 0.04), (CUT + DOOR.top) / 2, ROOM.maxZ - 0.05], undefined, 0);
  // Gables front and back, up under the ridge.
  gable(parts, ROOM.maxX, ROOM.maxZ - 0.05, WALL_TOP, RIDGE - 0.25, C.plankDark);
  gable(parts, ROOM.maxX, ROOM.minZ + 0.05, WALL_TOP, RIDGE - 0.25, C.plankDark);
  // A small vent in the front gable, and windows with shutters on the sides.
  box(parts, 0.5, 0.36, 0.06, '#3a2a1c', [0, WALL_TOP + 0.75, ROOM.maxZ + 0.0]);
  for (const sx of [-1, 1] as const) windowOnSide(parts, sx, sx * ROOM.maxX, F + 1.45, -1.1, 0.7, 0.5);
  // Tie beams and the ridge beam inside.
  for (const z of [ROOM.minZ + 0.3, -1.1, ROOM.maxZ - 0.3]) box(parts, ROOM.maxX - ROOM.minX, 0.12, 0.12, C.woodDark, [0, WALL_TOP + 0.02, z], undefined, 0);
  // The door stands open against the inside of the front wall.
  box(parts, 0.06, DOOR.top - F - 0.04, 0.95, C.woodDark, [DOOR.halfW + 0.07, (F + DOOR.top) / 2, ROOM.maxZ - 0.6], undefined, 0);
  return mergeParts(parts);
}

function roof(): THREE.BufferGeometry {
  const parts: Parts = [];
  saddleRoofZ(parts, ROOF_HALF, ROOF_BACK, ROOF_FRONT, EAVE, RIDGE, C.thatch, C.thatchLight, createRng(303));
  // Crossed gable ends at the ridge, as on many lumbung.
  for (const z of [ROOF_BACK + 0.05, ROOF_FRONT - 0.05]) {
    for (const sx of [-1, 1]) box(parts, 0.08, 0.9, 0.08, C.woodDark, [sx * 0.18, RIDGE + 0.3, z], [0, 0, sx * -0.6], 0);
  }
  return mergeParts(parts);
}

function interior(): THREE.BufferGeometry {
  const parts: Parts = [];
  // The para-para: a two-tier bamboo rack along the back wall.
  shelves(parts, 0, -2.08, 4.4, 0.5, 2, 0.35, 0.45, F);
  // The rail on the right wall that the corn hangs from, with its pegs.
  cyl(parts, 0.03, 0.03, 1.95, C.bambooDark, [2.2, F + 0.88, -0.75], [Math.PI / 2, 0, 0], 6);
  for (const [x, y, z] of CORN_SLOTS) cyl(parts, 0.015, 0.015, 0.1, C.woodDark, [x, y, z], [0, 0, Math.PI / 2], 4);
  // Boards under the sacks, to keep them off the floor.
  box(parts, 0.86, 0.05, 1.6, C.woodDark, [-1.8, F + 0.025, -1.0], undefined, 0.05);
  // A tampah leaning by the door, a broom of palm ribs (sapu lidi) and an oil lamp on the wall.
  const tampah = tampahGeometry();
  tampah.rotateX(-1.25);
  tampah.translate(-1.3, F + 0.36, 0.12);
  parts.push(tampah);
  cyl(parts, 0.012, 0.012, 0.75, C.woodLight, [1.25, F + 0.5, 0.13], [-0.2, 0, 0.1], 4);
  cyl(parts, 0.09, 0.02, 0.32, '#c9a35a', [1.27, F + 0.13, 0.17], [-0.2, 0, 0.1], 7);
  box(parts, 0.06, 0.12, 0.06, C.woodDark, [-0.95, F + 0.82, 0.18], undefined, 0);
  cyl(parts, 0.05, 0.06, 0.12, '#b5653a', [-0.95, F + 0.94, 0.18], undefined, 7);
  // Two bundles of padi kept for seed, hung by the door as farmers do.
  for (const x of [0.75, 0.95]) {
    cyl(parts, 0.06, 0.04, 0.36, C.strawDark, [x, F + 0.7, 0.16], undefined, 6);
    cyl(parts, 0.08, 0.05, 0.16, '#d8b048', [x, F + 0.46, 0.16], undefined, 6);
  }
  return mergeParts(parts);
}

function colliders(): LocalCollider[] {
  return [
    ...platformRimColliders(BARN_LAYOUT.platform, BARN_LAYOUT.steps),
    ...roomWallColliders(ROOM, DOOR),
    // Sacks, the rack, the corn rail.
    { kind: 'box', minX: -2.3, maxX: -1.4, minZ: -1.82, maxZ: -0.2 },
    { kind: 'box', minX: -2.3, maxX: 2.3, minZ: -2.4, maxZ: -1.82 },
    { kind: 'box', minX: 2.04, maxX: 2.3, minZ: -1.82, maxZ: 0.25 },
  ];
}

export const BARN_BUILDING: WalkInDefinition = {
  id: 'barn',
  layout: BARN_LAYOUT,
  base,
  upper,
  roof,
  interior,
  colliders,
  interiorTarget: { x: 0.25, z: -1.05, reach: 2.1 },
};

/** Where a barn assistant works inside (local), and which way they face: the rack, the sacks. */
export const BARN_WORK_SPOTS = [
  { x: 0.4, z: -1.35, yaw: Math.PI },
  { x: -1.0, z: -0.7, yaw: -Math.PI / 2 },
] as const;

/** Sparkle height over the barn (ready to collect is never shown here, but kept consistent). */
export const BARN_TOP = RIDGE + 0.9;

/** The stock in the barn: sacks, corn and baskets, as instanced meshes updated on change. */
export class BarnContents {
  readonly group = new THREE.Group();
  private readonly sacks: THREE.InstancedMesh;
  private readonly corn: THREE.InstancedMesh;
  private readonly baskets: THREE.InstancedMesh;
  private readonly heaps: THREE.InstancedMesh;
  private key = '';
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly col = new THREE.Color();

  constructor(cache: AssetCache) {
    const make = (key: string, build: () => THREE.BufferGeometry, count: number): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(cache.geometry(key, build), cache.lowPoly, count);
      mesh.count = 0;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    this.sacks = make('prop:sack-white', () => sackGeometry('#ffffff'), BARN_SLOTS.sacks);
    this.corn = make('prop:corn-bunch', cornBunchGeometry, BARN_SLOTS.corn);
    this.baskets = make('prop:basket', basketGeometry, BARN_SLOTS.baskets);
    this.heaps = make('prop:heap', heapGeometry, BARN_SLOTS.baskets);
    this.group.name = 'barn:stock';
  }

  private place(mesh: THREE.InstancedMesh, i: number, at: readonly [number, number, number], rotY: number, scale: readonly [number, number, number] = [1, 1, 1], tilt = 0): void {
    this.q.setFromEuler(this.e.set(tilt, rotY, 0));
    this.m.compose(this.v.set(at[0], at[1], at[2]), this.q, this.s.set(scale[0], scale[1], scale[2]));
    mesh.setMatrixAt(i, this.m);
  }

  show(stock: BarnStock): void {
    const key = JSON.stringify(stock);
    if (key === this.key) return;
    this.key = key;
    const rng = createRng(17);
    const sacks = stock.gabahSacks + stock.berasSacks;
    for (let i = 0; i < sacks; i++) {
      this.place(this.sacks, i, SACK_SLOTS[i]!, (rng() - 0.5) * 0.6);
      this.sacks.setColorAt(i, this.col.set(i < stock.gabahSacks ? C.goni : C.white));
    }
    this.sacks.count = sacks;
    for (let i = 0; i < stock.corn; i++) this.place(this.corn, i, CORN_SLOTS[i]!, Math.PI / 2 + (rng() - 0.5) * 0.3);
    this.corn.count = stock.corn;
    // Baskets on the rack: three always stand there; the rest come with things to fill them.
    const baskets = Math.max(3, stock.baskets.length);
    for (let i = 0; i < baskets; i++) this.place(this.baskets, i, BASKET_SLOTS[i]!, rng() * Math.PI);
    this.baskets.count = baskets;
    stock.baskets.forEach((b, i) => {
      const at = BASKET_SLOTS[i]!;
      this.place(this.heaps, i, [at[0], at[1] + 0.06 + 0.06 * b.fill, at[2]], rng() * Math.PI, [1, 0.5 + b.fill, 1]);
      this.heaps.setColorAt(i, this.col.set(b.color));
    });
    this.heaps.count = stock.baskets.length;
    for (const mesh of [this.sacks, this.corn, this.baskets, this.heaps]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
