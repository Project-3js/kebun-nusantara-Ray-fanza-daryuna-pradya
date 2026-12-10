import * as THREE from 'three';
import type { AssetCache } from '../../assets/AssetCache';
import { createRng } from '../../core/rng';
import { mergeParts, paint } from '../../rendering/geometry';
import type { LocalCollider, WalkInDefinition } from '../walkIn';
import { MILL_SLOTS, type MillStock } from './stock';
import { C, box, cyl, roomWallColliders, roomWalls, sackGeometry, windowOnSide, type Parts } from './kit';

/**
 * The penggilingan (v1.5): a village rice mill with plastered walls and a clay-tile roof.
 * Inside, a huller (mesin penggiling) with its hopper is driven by a belt from a diesel
 * engine's flywheel; sacks of gabah wait by the hopper and the finished sacks stand by the
 * outlet; a platform scale, a small corn and chili grinder on a bench, and a heap of husk
 * (sekam) in the corner. While a job runs the flywheel turns and the huller shakes.
 *
 * Local frame: the door faces +z (the site isn't turned). The old mill stood within x ±1.3,
 * z ±1.15 (plus a wheel on its west side); the new one spans x −2.7…2.15 (roof) and
 * z −2.75…1.55, keeping its front where it was and clear of Pak Budi at x 2.6.
 */

const F = 0.12;
export const MILL_LAYOUT = {
  floorY: F,
  platform: { minX: -2.34, maxX: 1.79, minZ: -2.44, maxZ: 1.3 },
  steps: { x: 0, halfW: 0.62, topZ: 1.3, bottomZ: 1.62 },
  room: { minX: -2.4, maxX: 1.85, minZ: -2.5, maxZ: 1.3 },
  cutY: 1.0,
} as const;
const ROOM = MILL_LAYOUT.room;
const DOOR = { x: 0, halfW: 0.62, top: F + 1.95 };
const WALL_T = 0.12;
const WALL_TOP = F + 2.3;
const CUT = F + MILL_LAYOUT.cutY;
const PLASTER = '#e8dcbc';
const PLASTER_LOW = '#cdbf9c';
const TILE = '#b5532e';
const TILE_DARK = '#9c4526';
const MACHINE = '#4f7f6a';
const ENGINE = '#a8432f';

const HULLER = { x: -1.15, z: -1.45, w: 0.95, d: 0.7, h: 0.82 };
const ENGINE_AT = { x: -1.95, z: -0.25 };
const FLYWHEEL = { x: -1.95, y: F + 0.42, z: 0.12, r: 0.32 };
const SCALE = { x: 1.25, z: -1.95 };
const GRINDER = { x: 1.35, z: -0.55 };
const HUSK = { x: -1.95, z: -2.05 };

const WAITING_SLOTS: Array<[number, number, number]> = [[-0.35, F, -2.15], [0.1, F, -2.15], [-0.35, F + 0.47, -2.1], [0.1, F + 0.47, -2.1]];
const DONE_SLOTS: Array<[number, number, number]> = [];
for (const layer of [0, 1]) for (const x of [-1.95, -1.55, -1.15]) DONE_SLOTS.push([x + layer * 0.05, F + layer * 0.47, 0.82 - layer * 0.04]);

function base(): THREE.BufferGeometry {
  const rng = createRng(401);
  const parts: Parts = [];
  // Concrete slab with a stone plinth around it, and a low ramp at the door.
  box(parts, ROOM.maxX - ROOM.minX + 0.16, F, ROOM.maxZ - ROOM.minZ + 0.16, '#a59f90', [(ROOM.minX + ROOM.maxX) / 2, F / 2, (ROOM.minZ + ROOM.maxZ) / 2], undefined, 0.06, rng);
  box(parts, ROOM.maxX - ROOM.minX - 0.2, 0.01, ROOM.maxZ - ROOM.minZ - 0.2, C.cement, [(ROOM.minX + ROOM.maxX) / 2, F + 0.005, (ROOM.minZ + ROOM.maxZ) / 2], undefined, 0.05, rng);
  const s = MILL_LAYOUT.steps;
  const ramp = new THREE.BoxGeometry(s.halfW * 2, 0.04, Math.hypot(s.bottomZ - s.topZ, F));
  parts.push(paint(ramp, '#a59f90', { position: [s.x, F / 2, (s.topZ + s.bottomZ) / 2], rotation: [Math.atan2(F, s.bottomZ - s.topZ), 0, 0] }));
  // Lower walls: a darker plinth band, then plaster up to the cut.
  roomWalls(parts, ROOM, F - 0.01, F + 0.35, DOOR, PLASTER_LOW, WALL_T);
  roomWalls(parts, ROOM, F + 0.35, CUT, DOOR, PLASTER, WALL_T);
  for (const sx of [-1, 1]) box(parts, 0.1, CUT - F, 0.16, C.woodDark, [sx * (DOOR.halfW + 0.05), (F + CUT) / 2, ROOM.maxZ - WALL_T / 2], undefined, 0);
  // Pillars at the corners (lower part).
  for (const x of [ROOM.minX + 0.08, ROOM.maxX - 0.08]) for (const z of [ROOM.minZ + 0.08, ROOM.maxZ - 0.08]) box(parts, 0.2, CUT - F + 0.02, 0.2, '#d6c8a2', [x, (F + CUT) / 2, z], undefined, 0);
  return mergeParts(parts);
}

function upper(): THREE.BufferGeometry {
  const parts: Parts = [];
  roomWalls(parts, ROOM, CUT, WALL_TOP, DOOR, PLASTER, WALL_T, 0, undefined, C.woodDark);
  for (const x of [ROOM.minX + 0.08, ROOM.maxX - 0.08]) for (const z of [ROOM.minZ + 0.08, ROOM.maxZ - 0.08]) box(parts, 0.2, WALL_TOP - CUT + 0.08, 0.2, '#d6c8a2', [x, (CUT + WALL_TOP) / 2 + 0.04, z], undefined, 0);
  for (const sx of [-1, 1]) box(parts, 0.1, DOOR.top - CUT, 0.16, C.woodDark, [sx * (DOOR.halfW + 0.05), (CUT + DOOR.top) / 2, ROOM.maxZ - WALL_T / 2], undefined, 0);
  // Barred windows (jendela berjeruji) on both sides and the front.
  for (const sx of [-1, 1] as const) {
    const x = sx < 0 ? ROOM.minX : ROOM.maxX;
    windowOnSide(parts, sx, x, F + 1.55, -0.8, 0.8, 0.6);
    for (let i = -1; i <= 1; i++) box(parts, 0.03, 0.6, 0.03, C.woodDark, [x + sx * 0.04, F + 1.55, -0.8 + i * 0.22], undefined, 0);
  }
  box(parts, 0.75, 0.55, 0.06, '#3a2a1c', [1.1, F + 1.55, ROOM.maxZ + 0.005]);
  for (let i = -1; i <= 1; i++) box(parts, 0.03, 0.55, 0.03, C.woodDark, [1.1 + i * 0.2, F + 1.55, ROOM.maxZ + 0.04], undefined, 0);
  // Ring beam under the roof.
  box(parts, ROOM.maxX - ROOM.minX, 0.14, 0.14, C.woodDark, [(ROOM.minX + ROOM.maxX) / 2, WALL_TOP + 0.05, ROOM.maxZ - 0.07], undefined, 0);
  box(parts, ROOM.maxX - ROOM.minX, 0.14, 0.14, C.woodDark, [(ROOM.minX + ROOM.maxX) / 2, WALL_TOP + 0.05, ROOM.minZ + 0.07], undefined, 0);
  // The husk blower's pipe going out through the back wall, high up.
  cyl(parts, 0.08, 0.08, 1.0, C.metal, [HULLER.x - 0.1, F + 1.45, ROOM.minZ + 0.3], [Math.PI / 2, 0, 0], 8);
  return mergeParts(parts);
}

function roof(): THREE.BufferGeometry {
  const parts: Parts = [];
  const cx = (ROOM.minX + ROOM.maxX) / 2;
  const cz = (ROOM.minZ + ROOM.maxZ) / 2;
  const hx = (ROOM.maxX - ROOM.minX) / 2 + 0.3;
  const hz = (ROOM.maxZ - ROOM.minZ) / 2 + 0.25;
  // A clay-tile hipped roof (genteng), in two tiers like a limasan.
  const lower = new THREE.ConeGeometry(Math.SQRT2, 1, 4, 1);
  lower.rotateY(Math.PI / 4);
  parts.push(paint(lower, TILE, { position: [cx, WALL_TOP + 0.75, cz], scale: [hx, 1.5, hz] }, 0.06, createRng(402)));
  const top = new THREE.ConeGeometry(Math.SQRT2, 1, 4, 1);
  top.rotateY(Math.PI / 4);
  parts.push(paint(top, TILE_DARK, { position: [cx, WALL_TOP + 1.42, cz], scale: [hx * 0.42, 0.7, hz * 0.42] }, 0.06, createRng(403)));
  return mergeParts(parts);
}

function interior(): THREE.BufferGeometry {
  const parts: Parts = [];
  const H = HULLER;
  // The huller: a steel body on a frame, a hopper on top and a chute at the front.
  box(parts, H.w, H.h - 0.25, H.d, MACHINE, [H.x, F + 0.25 + (H.h - 0.25) / 2, H.z], undefined, 0.04);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(parts, 0.07, 0.25, 0.07, C.metalDark, [H.x + sx * (H.w / 2 - 0.06), F + 0.125, H.z + sz * (H.d / 2 - 0.06)], undefined, 0);
  parts.push(paint(new THREE.CylinderGeometry(0.36, 0.12, 0.34, 4), MACHINE, { position: [H.x + 0.1, F + H.h + 0.17, H.z], rotation: [0, Math.PI / 4, 0] }, 0.04));
  box(parts, 0.2, 0.06, 0.4, C.metal, [H.x + 0.25, F + 0.5, H.z + H.d / 2 + 0.16], [0.5, 0, 0], 0);
  // A pulley on the huller's side.
  cyl(parts, 0.16, 0.16, 0.06, C.metalDark, [H.x - H.w / 2 - 0.04, F + 0.62, H.z + 0.05], [0, 0, Math.PI / 2], 10);
  // The diesel engine on its timber bed.
  box(parts, 0.7, 0.12, 0.55, C.woodDark, [ENGINE_AT.x, F + 0.06, ENGINE_AT.z], undefined, 0);
  box(parts, 0.42, 0.38, 0.5, ENGINE, [ENGINE_AT.x, F + 0.31, ENGINE_AT.z], undefined, 0.04);
  cyl(parts, 0.05, 0.05, 0.26, C.metalDark, [ENGINE_AT.x - 0.08, F + 0.62, ENGINE_AT.z - 0.12], undefined, 6);
  box(parts, 0.3, 0.16, 0.22, '#6a3a2a', [ENGINE_AT.x, F + 0.58, ENGINE_AT.z - 0.05], undefined, 0);
  // The belt from the engine's flywheel up to the huller's pulley (two runs).
  const from = new THREE.Vector3(FLYWHEEL.x + 0.05, FLYWHEEL.y, FLYWHEEL.z);
  const to = new THREE.Vector3(H.x - H.w / 2 - 0.04, F + 0.62, H.z + 0.05);
  for (const dy of [-0.14, 0.14]) {
    const a = from.clone().setY(from.y + dy * 1.8);
    const b = to.clone().setY(to.y + dy);
    const len = a.distanceTo(b);
    const g = new THREE.BoxGeometry(0.05, 0.012, len);
    g.lookAt(b.clone().sub(a));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    parts.push(paint(g, '#2a2420'));
  }
  // Platform scale (timbangan duduk) with its beam and weights.
  box(parts, 0.55, 0.08, 0.55, C.metalDark, [SCALE.x, F + 0.04, SCALE.z], undefined, 0);
  box(parts, 0.07, 0.75, 0.07, C.metal, [SCALE.x - 0.22, F + 0.45, SCALE.z - 0.22], undefined, 0);
  box(parts, 0.5, 0.04, 0.05, C.metal, [SCALE.x, F + 0.82, SCALE.z - 0.22], undefined, 0);
  cyl(parts, 0.04, 0.04, 0.06, '#3a3a3a', [SCALE.x + 0.18, F + 0.76, SCALE.z - 0.22], undefined, 6);
  // The small grinder for corn and chili on a bench, with a bin.
  box(parts, 0.75, 0.06, 0.5, C.wood, [GRINDER.x, F + 0.55, GRINDER.z], undefined, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(parts, 0.06, 0.55, 0.06, C.woodDark, [GRINDER.x + sx * 0.3, F + 0.275, GRINDER.z + sz * 0.19], undefined, 0);
  box(parts, 0.3, 0.3, 0.28, '#5f6f7a', [GRINDER.x, F + 0.73, GRINDER.z], undefined, 0.04);
  parts.push(paint(new THREE.CylinderGeometry(0.15, 0.06, 0.18, 4), '#5f6f7a', { position: [GRINDER.x, F + 0.97, GRINDER.z], rotation: [0, Math.PI / 4, 0] }));
  cyl(parts, 0.16, 0.13, 0.22, '#c99a4a', [GRINDER.x - 0.05, F + 0.11, GRINDER.z + 0.5], undefined, 9);
  // Husk (sekam) heaped in the corner, and bran (dedak) in a basket by the huller.
  parts.push(paint(new THREE.ConeGeometry(0.42, 0.42, 8), '#d6b97a', { position: [HUSK.x, F + 0.21, HUSK.z] }, 0.1, createRng(404)));
  cyl(parts, 0.2, 0.16, 0.2, '#b08a4f', [H.x + 0.75, F + 0.1, H.z + 0.55], undefined, 9);
  parts.push(paint(new THREE.SphereGeometry(0.18, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#c9a87a', { position: [H.x + 0.75, F + 0.18, H.z + 0.55], scale: [1, 0.45, 1] }));
  // An empty sack hung on a nail and a sickle by the door.
  box(parts, 0.38, 0.5, 0.02, C.goni, [-1.0, F + 0.7, ROOM.maxZ - WALL_T - 0.012], undefined, 0.08);
  return mergeParts(parts);
}

function flywheelGeometry(): THREE.BufferGeometry {
  const wheel = new THREE.CylinderGeometry(FLYWHEEL.r, FLYWHEEL.r, 0.07, 14);
  wheel.rotateZ(Math.PI / 2);
  const spoke = new THREE.BoxGeometry(0.05, FLYWHEEL.r * 1.8, 0.05);
  const spoke2 = new THREE.BoxGeometry(0.05, 0.05, FLYWHEEL.r * 1.8);
  return mergeParts([paint(wheel, '#3a3e42', undefined, 0.05, createRng(405)), paint(spoke, '#c7442e', { position: [0.04, 0, 0] }), paint(spoke2, '#c7442e', { position: [0.04, 0, 0] })]);
}

function colliders(): LocalCollider[] {
  const H = HULLER;
  return [
    ...roomWallColliders(ROOM, DOOR, WALL_T),
    // The huller with its pulley side, the engine and flywheel, the scale, the grinder bench, the husk.
    { kind: 'box', minX: H.x - H.w / 2 - 0.1, maxX: H.x + H.w / 2 + 0.05, minZ: H.z - H.d / 2 - 0.05, maxZ: H.z + H.d / 2 + 0.25 },
    { kind: 'box', minX: ENGINE_AT.x - 0.38, maxX: ENGINE_AT.x + 0.38, minZ: ENGINE_AT.z - 0.32, maxZ: FLYWHEEL.z + 0.08 },
    { kind: 'box', minX: SCALE.x - 0.3, maxX: SCALE.x + 0.3, minZ: SCALE.z - 0.3, maxZ: SCALE.z + 0.3 },
    { kind: 'box', minX: GRINDER.x - 0.4, maxX: ROOM.maxX, minZ: GRINDER.z - 0.27, maxZ: GRINDER.z + 0.68 },
    { kind: 'circle', x: HUSK.x, z: HUSK.z, r: 0.4 },
    // Sacks waiting by the hopper and the finished sacks by the outlet.
    { kind: 'box', minX: -0.6, maxX: 0.35, minZ: ROOM.minZ, maxZ: -1.9 },
    { kind: 'box', minX: -2.2, maxX: -0.92, minZ: 0.58, maxZ: 1.05 },
  ];
}

export const MILL_BUILDING: WalkInDefinition = {
  id: 'corn-mill',
  layout: MILL_LAYOUT,
  base,
  upper,
  roof,
  interior,
  colliders,
  interiorTarget: { x: -0.45, z: -0.45, reach: 2.2 },
};

export const MILL_TOP = WALL_TOP + 2.2;

/** Where a worker runs the mill (local): at the huller, then at the grinder. */
export const MILL_WORK_SPOTS = [
  { x: -0.9, z: -0.45, yaw: Math.PI },
  { x: 0.55, z: -0.55, yaw: Math.PI / 2 },
] as const;

/** The mill's moving parts and sacks. */
export class MillContents {
  readonly group = new THREE.Group();
  private readonly flywheel: THREE.Mesh;
  private readonly waiting: THREE.InstancedMesh;
  private readonly done: THREE.InstancedMesh;
  private key = '';
  private working = false;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly col = new THREE.Color();
  private readonly shaker: THREE.Object3D;

  constructor(cache: AssetCache, interiorMesh: THREE.Object3D) {
    this.group.name = 'mill:contents';
    this.flywheel = new THREE.Mesh(cache.geometry('prop:mill-flywheel', flywheelGeometry), cache.lowPoly);
    this.flywheel.position.set(FLYWHEEL.x, FLYWHEEL.y, FLYWHEEL.z);
    this.group.add(this.flywheel);
    const make = (count: number): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(cache.geometry('prop:sack-white', () => sackGeometry('#ffffff')), cache.lowPoly, count);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    this.waiting = make(MILL_SLOTS.waiting);
    this.done = make(MILL_SLOTS.done);
    this.shaker = interiorMesh;
  }

  setWorking(working: boolean): void {
    this.working = working;
    if (!working) this.shaker.position.set(0, 0, 0);
  }

  show(stock: MillStock): void {
    const key = JSON.stringify(stock);
    if (key === this.key) return;
    this.key = key;
    const fill = (mesh: THREE.InstancedMesh, slots: Array<[number, number, number]>, colours: string[]): void => {
      colours.forEach((c, i) => {
        const at = slots[i]!;
        this.q.setFromAxisAngle(this.v.set(0, 1, 0), (i * 1.7) % 0.8 - 0.4);
        this.m.compose(this.v.set(at[0], at[1], at[2]), this.q, this.one);
        mesh.setMatrixAt(i, this.m);
        mesh.setColorAt(i, this.col.set(c));
      });
      mesh.count = colours.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    fill(this.waiting, WAITING_SLOTS, stock.waiting);
    fill(this.done, DONE_SLOTS, stock.done);
  }

  update(time: number, dt: number): void {
    if (!this.working) return;
    this.flywheel.rotation.x -= dt * 9;
    // The machines shake a little while they run.
    this.shaker.position.set(Math.sin(time * 61) * 0.004, Math.abs(Math.sin(time * 47)) * 0.003, Math.cos(time * 53) * 0.003);
  }
}
