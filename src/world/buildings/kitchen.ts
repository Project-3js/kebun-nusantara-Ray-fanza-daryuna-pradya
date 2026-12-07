import * as THREE from 'three';
import type { AssetCache } from '../../assets/AssetCache';
import { createRng } from '../../core/rng';
import { mergeParts, paint } from '../../rendering/geometry';
import type { LocalCollider, WalkInDefinition } from '../walkIn';
import { KITCHEN_SLOTS, type ShelfItem } from './stock';
import { C, bottleGeometry, box, cyl, firewood, hipRoof, jarGeometry, roomWallColliders, roomWalls, shelves, table, tungku, type Parts } from './kit';

/**
 * The dapur sambal (v1.5): a village kitchen of bamboo under a thatched roof, open above
 * waist height so the smoke can get out. Inside: a clay tungku with a wajan and a pot, a work
 * table with the cobek and ulekan, a rack of spices whose lower shelves hold the jars and
 * bottles waiting to be collected, a water jar and firewood. Steam rises from the wajan and
 * the fire glows while something is cooking.
 *
 * The site stands at an angle (−0.5 rad); everything here is in its own frame, door to +z.
 * It only exists once built; before that the pegged-out site shows (facilities.ts).
 */

const F = 0.1;
export const KITCHEN_LAYOUT = {
  floorY: F,
  platform: { minX: -1.69, maxX: 1.69, minZ: -1.49, maxZ: 1.35 },
  steps: { x: 0, halfW: 0.7, topZ: 1.35, bottomZ: 1.65 },
  room: { minX: -1.75, maxX: 1.75, minZ: -1.55, maxZ: 1.35 },
  cutY: 0.95,
} as const;
const ROOM = KITCHEN_LAYOUT.room;
const DOOR = { x: 0, halfW: 0.7, top: F + 1.9 };
const CUT = F + KITCHEN_LAYOUT.cutY;
const POST_TOP = F + 2.15;

const STOVE = { x: -0.85, z: -1.17, w: 1.2, d: 0.55, h: 0.62 };
const TABLE = { x: 1.18, z: -0.25, w: 0.62, d: 1.25, h: 0.75 };
const RACK = { x: 0.95, z: -1.33, w: 1.15, d: 0.3 };
const GENTONG = { x: -1.43, z: -0.1 };
const WOOD = { x: -1.35, z: 0.85 };

/** Where the wajan's steam rises from (local). */
const WOK = { x: STOVE.x - STOVE.w / 4, y: F + STOVE.h + 0.12, z: STOVE.z };
/** Jar and bottle places on the rack's two lower shelves. */
const SHELF_SLOTS: Array<[number, number, number]> = [];
for (const tier of [0, 1, 2]) for (let i = 0; i < 4; i++) SHELF_SLOTS.push([RACK.x - 0.42 + i * 0.28, F + 0.32 + tier * 0.27 + 0.025, RACK.z]);

function base(): THREE.BufferGeometry {
  const rng = createRng(501);
  const parts: Parts = [];
  box(parts, ROOM.maxX - ROOM.minX + 0.12, F, ROOM.maxZ - ROOM.minZ + 0.12, '#8f7a5a', [0, F / 2, (ROOM.minZ + ROOM.maxZ) / 2], undefined, 0.06, rng);
  box(parts, ROOM.maxX - ROOM.minX - 0.2, 0.01, ROOM.maxZ - ROOM.minZ - 0.2, '#a08a66', [0, F + 0.005, (ROOM.minZ + ROOM.maxZ) / 2], undefined, 0.06, rng);
  const s = KITCHEN_LAYOUT.steps;
  const ramp = new THREE.BoxGeometry(s.halfW * 2, 0.04, Math.hypot(s.bottomZ - s.topZ, F));
  parts.push(paint(ramp, '#8f7a5a', { position: [s.x, F / 2, (s.topZ + s.bottomZ) / 2], rotation: [Math.atan2(F, s.bottomZ - s.topZ), 0, 0] }));
  // Woven bamboo half walls (gedek) up to the cut, with a wide opening at the front.
  roomWalls(parts, ROOM, F - 0.01, CUT, DOOR, C.bambooWall, 0.08, 0.16, '#d9bf86');
  // Bamboo posts at the corners and beside the opening (lower part).
  for (const x of [ROOM.minX + 0.05, 0 - DOOR.halfW - 0.05, DOOR.halfW + 0.05, ROOM.maxX - 0.05]) cyl(parts, 0.06, 0.07, CUT - F + 0.02, C.bambooDark, [x, (F + CUT) / 2, ROOM.maxZ - 0.04], undefined, 6);
  for (const x of [ROOM.minX + 0.05, ROOM.maxX - 0.05]) cyl(parts, 0.06, 0.07, CUT - F + 0.02, C.bambooDark, [x, (F + CUT) / 2, ROOM.minZ + 0.05], undefined, 6);
  // A bamboo top rail along the half walls.
  for (const [ax, az, bx, bz] of [[ROOM.minX, ROOM.minZ + 0.04, ROOM.maxX, ROOM.minZ + 0.04], [ROOM.minX + 0.04, ROOM.minZ, ROOM.minX + 0.04, ROOM.maxZ], [ROOM.maxX - 0.04, ROOM.minZ, ROOM.maxX - 0.04, ROOM.maxZ]] as const) {
    const len = Math.hypot(bx - ax, bz - az);
    const g = new THREE.CylinderGeometry(0.035, 0.035, len, 6);
    g.rotateX(Math.PI / 2);
    g.rotateY(Math.atan2(bx - ax, bz - az));
    parts.push(paint(g, C.bamboo, { position: [(ax + bx) / 2, CUT + 0.02, (az + bz) / 2] }));
  }
  return mergeParts(parts);
}

function upper(): THREE.BufferGeometry {
  const parts: Parts = [];
  // Open above the half walls: only posts and a few rails, so the smoke can get out.
  for (const x of [ROOM.minX + 0.05, -DOOR.halfW - 0.05, DOOR.halfW + 0.05, ROOM.maxX - 0.05]) cyl(parts, 0.06, 0.06, POST_TOP - CUT, C.bambooDark, [x, (CUT + POST_TOP) / 2, ROOM.maxZ - 0.04], undefined, 6);
  for (const x of [ROOM.minX + 0.05, ROOM.maxX - 0.05]) cyl(parts, 0.06, 0.06, POST_TOP - CUT, C.bambooDark, [x, (CUT + POST_TOP) / 2, ROOM.minZ + 0.05], undefined, 6);
  box(parts, ROOM.maxX - ROOM.minX, 0.1, 0.1, C.bambooDark, [0, POST_TOP, ROOM.maxZ - 0.04], undefined, 0);
  box(parts, ROOM.maxX - ROOM.minX, 0.1, 0.1, C.bambooDark, [0, POST_TOP, ROOM.minZ + 0.05], undefined, 0);
  box(parts, 0.1, 0.1, ROOM.maxZ - ROOM.minZ, C.bambooDark, [ROOM.minX + 0.05, POST_TOP, (ROOM.minZ + ROOM.maxZ) / 2], undefined, 0);
  box(parts, 0.1, 0.1, ROOM.maxZ - ROOM.minZ, C.bambooDark, [ROOM.maxX - 0.05, POST_TOP, (ROOM.minZ + ROOM.maxZ) / 2], undefined, 0);
  // A sooty strip of gedek above the stove, and a shelf of drying chilies hung from the rail.
  box(parts, 1.4, 0.55, 0.05, '#7a6a4a', [STOVE.x, CUT + 0.45, ROOM.minZ + 0.06], undefined, 0.08);
  for (let i = 0; i < 6; i++) cyl(parts, 0.02, 0.015, 0.28, '#c7341f', [0.4 + i * 0.13, POST_TOP - 0.2, ROOM.maxZ - 0.06], undefined, 4);
  return mergeParts(parts);
}

function roof(): THREE.BufferGeometry {
  const parts: Parts = [];
  const hx = (ROOM.maxX - ROOM.minX) / 2 + 0.3;
  const hz = (ROOM.maxZ - ROOM.minZ) / 2 + 0.3;
  hipRoof(parts, Math.SQRT2, 1, POST_TOP + 0.55, [hx, 1.1, hz], C.thatch, createRng(502));
  // A raised ridge cap to let the smoke out.
  hipRoof(parts, Math.SQRT2, 1, POST_TOP + 1.12, [hx * 0.3, 0.45, hz * 0.3], C.thatchLight, createRng(503));
  return mergeParts(parts);
}

function interior(): THREE.BufferGeometry {
  const parts: Parts = [];
  const holes = tungku(parts, STOVE.x, STOVE.z, F, 2, STOVE.w, STOVE.d, STOVE.h);
  // The wajan on the left hole, a soot-black pot on the right, and a ladle.
  const wok = holes[0]!;
  parts.push(paint(new THREE.SphereGeometry(0.26, 10, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#2f2f30', { position: [wok.x, wok.y + 0.14, wok.z], scale: [1, 0.5, 1] }));
  parts.push(paint(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 10), '#b83a22', { position: [wok.x, wok.y + 0.1, wok.z] }));
  const pot = holes[1]!;
  cyl(parts, 0.17, 0.15, 0.24, '#3a2a1c', [pot.x, pot.y + 0.12, pot.z], undefined, 9);
  cyl(parts, 0.18, 0.18, 0.02, '#5a4a3a', [pot.x, pot.y + 0.25, pot.z], undefined, 9);
  cyl(parts, 0.012, 0.012, 0.4, C.woodLight, [wok.x + 0.2, wok.y + 0.22, wok.z + 0.08], [0, 0, 0.9], 4);
  // The work table with the cobek and ulekan, chilies, tomatoes and shallots.
  table(parts, TABLE.x, TABLE.z, TABLE.w, TABLE.d, TABLE.h, F);
  const top = F + TABLE.h + 0.03;
  parts.push(paint(new THREE.CylinderGeometry(0.2, 0.14, 0.08, 10), C.stone, { position: [TABLE.x, top + 0.04, TABLE.z - 0.15] }));
  cyl(parts, 0.16, 0.16, 0.02, '#c7442e', [TABLE.x, top + 0.075, TABLE.z - 0.15], undefined, 10);
  cyl(parts, 0.03, 0.04, 0.16, C.stone, [TABLE.x + 0.08, top + 0.14, TABLE.z - 0.1], [0.4, 0, 0.6], 6);
  const rng = createRng(504);
  for (let i = 0; i < 6; i++) parts.push(paint(new THREE.ConeGeometry(0.022, 0.12, 4), '#d2361f', { position: [TABLE.x + (rng() - 0.5) * 0.3, top + 0.02, TABLE.z + 0.25 + (rng() - 0.5) * 0.2], rotation: [Math.PI / 2, rng() * 6, 0] }));
  for (let i = 0; i < 3; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.05, 1), '#e04a2c', { position: [TABLE.x - 0.15 + i * 0.1, top + 0.04, TABLE.z + 0.45] }));
  for (let i = 0; i < 3; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.03, 0), '#9a4a6a', { position: [TABLE.x + 0.15, top + 0.025, TABLE.z + 0.1 + i * 0.06] }));
  box(parts, 0.3, 0.02, 0.2, C.woodLight, [TABLE.x, top + 0.01, TABLE.z + 0.05]);
  // The spice rack: bumbu in small jars on the top shelf; the lower ones hold the products.
  shelves(parts, RACK.x, RACK.z, RACK.w, RACK.d, 4, 0.3, 0.27, F);
  const bumbu = ['#e8b93a', '#c8702a', '#8a4a2a', '#f2e3bc', '#6a8a3a'];
  for (let i = 0; i < 5; i++) cyl(parts, 0.04, 0.04, 0.09, bumbu[i]!, [RACK.x - 0.44 + i * 0.22, F + 0.3 + 3 * 0.27 + 0.065, RACK.z], undefined, 7);
  // A big water jar (gentong) with a dipper, and firewood by the opening.
  parts.push(paint(new THREE.SphereGeometry(0.27, 9, 7), C.clayDark, { position: [GENTONG.x, F + 0.3, GENTONG.z], scale: [1, 1.15, 1] }, 0.05, createRng(505)));
  cyl(parts, 0.2, 0.22, 0.04, C.clayDark, [GENTONG.x, F + 0.6, GENTONG.z], undefined, 9);
  cyl(parts, 0.012, 0.012, 0.36, C.woodLight, [GENTONG.x + 0.05, F + 0.7, GENTONG.z], [0, 0, 0.6], 4);
  firewood(parts, WOOD.x, WOOD.z, F);
  // A bakul of tomatoes and a tampah of chilies drying by the wall.
  cyl(parts, 0.17, 0.13, 0.16, '#b08a4f', [-1.4, F + 0.08, -0.65], undefined, 9);
  for (let i = 0; i < 4; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.055, 1), '#e04a2c', { position: [-1.4 + (i % 2) * 0.08 - 0.04, F + 0.19, -0.65 + (i < 2 ? -0.04 : 0.04)] }));
  return mergeParts(parts);
}

function colliders(): LocalCollider[] {
  return [
    ...roomWallColliders(ROOM, DOOR, 0.08),
    { kind: 'box', minX: STOVE.x - STOVE.w / 2 - 0.02, maxX: STOVE.x + STOVE.w / 2 + 0.02, minZ: ROOM.minZ, maxZ: STOVE.z + STOVE.d / 2 + 0.05 },
    { kind: 'box', minX: TABLE.x - TABLE.w / 2 - 0.03, maxX: ROOM.maxX, minZ: TABLE.z - TABLE.d / 2 - 0.03, maxZ: TABLE.z + TABLE.d / 2 + 0.03 },
    { kind: 'box', minX: RACK.x - RACK.w / 2, maxX: RACK.x + RACK.w / 2, minZ: ROOM.minZ, maxZ: RACK.z + RACK.d / 2 + 0.02 },
    { kind: 'circle', x: GENTONG.x, z: GENTONG.z, r: 0.3 },
    { kind: 'box', minX: ROOM.minX, maxX: WOOD.x + 0.3, minZ: WOOD.z - 0.3, maxZ: WOOD.z + 0.3 },
    { kind: 'circle', x: -1.4, z: -0.65, r: 0.2 },
  ];
}

export const KITCHEN_BUILDING: WalkInDefinition = {
  id: 'sambal-kitchen',
  layout: KITCHEN_LAYOUT,
  base,
  upper,
  roof,
  interior,
  colliders,
  interiorTarget: { x: 0.1, z: -0.3, reach: 2.0 },
};

export const KITCHEN_TOP = POST_TOP + 1.6;

/** Where a worker cooks (local): at the tungku, then at the table with the cobek. */
export const KITCHEN_WORK_SPOTS = [
  { x: -0.85, z: -0.45, yaw: Math.PI },
  { x: 0.45, z: -0.3, yaw: Math.PI / 2 },
] as const;

function puffGeometry(): THREE.BufferGeometry {
  return mergeParts([paint(new THREE.IcosahedronGeometry(0.12, 0), '#ffffff')]);
}

function glowGeometry(): THREE.BufferGeometry {
  return mergeParts(
    [0, 1].map((i) => paint(new THREE.BoxGeometry(0.16, 0.12, 0.02), '#ffb347', { position: [STOVE.x - STOVE.w / 2 + (i + 0.5) * (STOVE.w / 2), F + 0.15, STOVE.z + STOVE.d / 2 + 0.02] })),
  );
}

/** Steam, fire glow, and the jars and bottles on the rack. */
export class KitchenContents {
  readonly group = new THREE.Group();
  private readonly jars: THREE.InstancedMesh;
  private readonly bottles: THREE.InstancedMesh;
  private readonly puffs: THREE.Mesh[] = [];
  private readonly glow: THREE.Mesh;
  private cooking = false;
  private key = '';
  private readonly m = new THREE.Matrix4();
  private readonly col = new THREE.Color();

  constructor(cache: AssetCache) {
    this.group.name = 'kitchen:contents';
    const make = (key: string, build: () => THREE.BufferGeometry): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(cache.geometry(key, build), cache.lowPoly, KITCHEN_SLOTS);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    this.jars = make('prop:jar', jarGeometry);
    this.bottles = make('prop:bottle', bottleGeometry);
    const steam = cache.material('steam', () => new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, flatShading: true, depthWrite: false }));
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(cache.geometry('prop:steam-puff', puffGeometry), steam);
      puff.visible = false;
      this.group.add(puff);
      this.puffs.push(puff);
    }
    this.glow = new THREE.Mesh(cache.geometry('prop:stove-glow', glowGeometry), cache.material('glow-unlit', () => new THREE.MeshBasicMaterial({ color: '#ffb347' })));
    this.glow.visible = false;
    this.group.add(this.glow);
  }

  setCooking(cooking: boolean): void {
    this.cooking = cooking;
    this.glow.visible = cooking;
    if (!cooking) for (const p of this.puffs) p.visible = false;
  }

  show(items: readonly ShelfItem[]): void {
    const key = JSON.stringify(items);
    if (key === this.key) return;
    this.key = key;
    let jars = 0;
    let bottles = 0;
    items.forEach((item, i) => {
      const at = SHELF_SLOTS[i]!;
      this.m.makeTranslation(at[0], at[1], at[2]);
      const mesh = item.shape === 'jar' ? this.jars : this.bottles;
      const n = item.shape === 'jar' ? jars++ : bottles++;
      mesh.setMatrixAt(n, this.m);
      mesh.setColorAt(n, this.col.set(item.color));
    });
    this.jars.count = jars;
    this.bottles.count = bottles;
    for (const mesh of [this.jars, this.bottles]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  update(time: number): void {
    if (!this.cooking) return;
    this.puffs.forEach((puff, i) => {
      puff.visible = true;
      const t = (time * 0.45 + i / this.puffs.length) % 1;
      puff.position.set(WOK.x + Math.sin(t * 6 + i) * 0.12, WOK.y + t * 1.5, WOK.z + Math.cos(t * 5 + i) * 0.06);
      puff.scale.setScalar(0.6 + t * 1.4);
    });
    (this.glow.material as THREE.MeshBasicMaterial).color.setHSL(0.08, 1, 0.55 + Math.sin(time * 9) * 0.06);
  }
}
