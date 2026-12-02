import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { PLAYER } from '../config/gameConfig';
import { createRng } from '../core/rng';
import { createLowPolyMaterial, mergeParts, paint } from '../rendering/geometry';
import type { Collider } from './colliders';
import { HOUSE } from './layout';
import { BUILDING_INFO } from '../config/buildingInfo';
import { namePlaque } from '../rendering/signText';

/**
 * The farmhouse: a rumah panggung (stilt house) the farmer can walk into. Steps lead up to a
 * veranda and through the door into one room with a bed. While the farmer is up on the
 * house, the roof and the upper half of the walls fade out so the camera can see inside.
 *
 * Everything is laid out in house-local coordinates (origin at the house's centre on the
 * ground, +z towards the front) and turned into world positions by one transform, so the
 * bed, its lying pose and the wake-up spot all follow if the house is ever moved or turned.
 */

const W = HOUSE.width;
const D = HOUSE.depth;
/** The house's turn about the vertical axis (it faces +z today). */
const HOUSE_ROT = 0;

/** Height of the floor surface (veranda and room) above the ground. */
export const FLOOR_Y = 1.26;
/** The raised platform: veranda in front, room behind. */
const PLATFORM = { minX: -(W + 0.6) / 2, maxX: (W + 0.6) / 2, minZ: 0.4 - (D + 1.4) / 2, maxZ: 0.4 + (D + 1.4) / 2 };
/** Outer faces of the room's walls. */
const ROOM = { minX: -(W - 0.4) / 2, maxX: (W - 0.4) / 2, minZ: -0.1 - (D - 0.6) / 2, maxZ: -0.1 + (D - 0.6) / 2 };
const WALL_T = 0.1;
const WALL_TOP = FLOOR_Y + 2.0;
/** The lower band of wall that stays when the upper part fades. */
const CUT_Y = FLOOR_Y + 0.95;
const DOOR_HALF = 0.55;
const DOOR_TOP = FLOOR_Y + 1.95;
/** Four steps down the front; the walking surface is a straight ramp along their noses. */
const STEP_COUNT = 4;
const STEP_RISE = 0.26;
const STEP_RUN = 0.36;
const STEPS = { halfW: 0.6, topZ: PLATFORM.maxZ, bottomZ: D / 2 + 1.35 + (STEP_COUNT - 1) * STEP_RUN + 0.19 };

/** The bed in house-local coordinates. Its head is at local −z (against the back wall). */
export const BED_LOCAL = { x: -1.95, z: -0.95, rotY: 0, width: 1.04, length: 2.04, mattressTop: 0.54, openSide: 1 as 1 | -1 } as const;
const CHEST_LOCAL = { x: 2.08, z: -1.62, w: 0.62, d: 0.95, h: 0.55 };
const TABLE_LOCAL = { x: 1.25, z: 0.45, w: 0.9, d: 0.6, h: 0.36 };

const WOOD = '#8a5a34';
const WOOD_DARK = '#5e3b22';
const BAMBOO_WALL = '#e6cf98';
const THATCH = '#8c5a30';
const THATCH_LIGHT = '#a8703c';
const MATTRESS = '#f1e6cf';
const PILLOW = '#fbf5e6';
const BATIK = '#3e5f8a';
const BATIK_BAND = '#d9a441';
const MAT = '#c9a964';

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Facing (rotation about the vertical axis), as the player uses it. */
  yaw: number;
}

/** House-local point to world coordinates. */
function toWorld(lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(HOUSE_ROT);
  const s = Math.sin(HOUSE_ROT);
  return { x: HOUSE.x + lx * c + lz * s, z: HOUSE.z - lx * s + lz * c };
}

/** World point to house-local coordinates. */
function toLocal(x: number, z: number): { x: number; z: number } {
  const dx = x - HOUSE.x;
  const dz = z - HOUSE.z;
  const c = Math.cos(HOUSE_ROT);
  const s = Math.sin(HOUSE_ROT);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** A point in the bed's own frame (x across, z along from head (−) to foot (+)) to world. */
function bedPoint(across: number, along: number): { x: number; z: number } {
  const c = Math.cos(BED_LOCAL.rotY);
  const s = Math.sin(BED_LOCAL.rotY);
  return toWorld(BED_LOCAL.x + across * c + along * s, BED_LOCAL.z - across * s + along * c);
}

/**
 * Height of the house's walking surfaces at a world point: the floor on the platform, a ramp
 * on the steps, or null off the house.
 */
export function farmhouseFloorAt(x: number, z: number): number | null {
  const p = toLocal(x, z);
  if (p.x >= PLATFORM.minX && p.x <= PLATFORM.maxX && p.z >= PLATFORM.minZ && p.z <= PLATFORM.maxZ) return FLOOR_Y;
  if (Math.abs(p.x) <= STEPS.halfW && p.z > STEPS.topZ && p.z <= STEPS.bottomZ) {
    return (FLOOR_Y * (STEPS.bottomZ - p.z)) / (STEPS.bottomZ - STEPS.topZ);
  }
  return null;
}

/** Whether a world point is up on the house (veranda or room). */
export function isOnFarmhouse(x: number, z: number): boolean {
  const p = toLocal(x, z);
  return p.x >= PLATFORM.minX && p.x <= PLATFORM.maxX && p.z >= PLATFORM.minZ && p.z <= PLATFORM.maxZ;
}

/** Whether a world point is inside the room (behind the front wall). */
export function isInFarmhouseRoom(x: number, z: number): boolean {
  const p = toLocal(x, z);
  return p.x > ROOM.minX && p.x < ROOM.maxX && p.z > ROOM.minZ && p.z < ROOM.maxZ;
}

/** Where the bed is, for the interaction prompt: its centre in world coordinates. */
export function bedCentre(): { x: number; z: number } {
  return bedPoint(0, 0);
}

/**
 * The spot beside the bed's open side where the farmer stands to lie down and gets up to,
 * clear of the bed by the farmer's radius and a margin. Level with the torso.
 */
export function bedSideSpot(): Pose {
  const across = BED_LOCAL.openSide * (BED_LOCAL.width / 2 + PLAYER.radius + 0.18);
  const p = bedPoint(across, -0.2);
  // Facing away from the bed, into the room, once up.
  const away = bedPoint(across * 2, -0.2);
  return { x: p.x, y: FLOOR_Y, z: p.z, yaw: Math.atan2(away.x - p.x, away.z - p.z) };
}

/**
 * The lying pose: the farmer's feet (the character's origin) just inside the foot end, body
 * along the bed with the head on the pillow, resting on the mattress.
 */
export function bedLyingPose(): Pose {
  const feet = bedPoint(0, BED_LOCAL.length / 2 - 0.12);
  const head = bedPoint(0, -BED_LOCAL.length / 2);
  // The character's back points down once lying, with its head toward local −z: face the foot.
  const yaw = Math.atan2(feet.x - head.x, feet.z - head.z);
  return { x: feet.x, y: FLOOR_Y + BED_LOCAL.mattressTop + 0.22, z: feet.z, yaw };
}

/** Bed footprint corners in world coordinates (for tests and colliders). */
export function bedFootprint(): Array<{ x: number; z: number }> {
  const a = BED_LOCAL.width / 2;
  const l = BED_LOCAL.length / 2;
  return [bedPoint(-a, -l), bedPoint(a, -l), bedPoint(a, l), bedPoint(-a, l)];
}

function seg(ax: number, az: number, bx: number, bz: number, r = 0.05): Collider {
  const a = toWorld(ax, az);
  const b = toWorld(bx, bz);
  return { kind: 'segment', ax: a.x, az: a.z, bx: b.x, bz: b.z, r };
}

function box(cx: number, cz: number, w: number, d: number): Collider {
  // The house isn't turned, so local boxes stay axis-aligned in the world.
  const c = toWorld(cx, cz);
  return { kind: 'box', minX: c.x - w / 2, maxX: c.x + w / 2, minZ: c.z - d / 2, maxZ: c.z + d / 2 };
}

/**
 * Solid edges. The platform's rim keeps people on the ground out from under the house and
 * keeps the farmer from stepping off the veranda; the only way up is the steps. Walls have a
 * door gap; the strips of floor beside and behind the room are closed off.
 */
export function farmhouseColliders(): Collider[] {
  const P = PLATFORM;
  const R = ROOM;
  const wallZFront = R.maxZ - WALL_T / 2;
  return [
    // Platform rim, open only at the steps.
    seg(P.minX, P.minZ, P.maxX, P.minZ),
    seg(P.minX, P.minZ, P.minX, P.maxZ),
    seg(P.maxX, P.minZ, P.maxX, P.maxZ),
    seg(P.minX, P.maxZ, -STEPS.halfW, P.maxZ),
    seg(STEPS.halfW, P.maxZ, P.maxX, P.maxZ),
    // Sides of the steps.
    seg(-STEPS.halfW, P.maxZ, -STEPS.halfW, STEPS.bottomZ),
    seg(STEPS.halfW, P.maxZ, STEPS.halfW, STEPS.bottomZ),
    // Room walls, with the door.
    seg(R.minX, R.minZ + WALL_T / 2, R.maxX, R.minZ + WALL_T / 2),
    seg(R.minX + WALL_T / 2, R.minZ, R.minX + WALL_T / 2, R.maxZ),
    seg(R.maxX - WALL_T / 2, R.minZ, R.maxX - WALL_T / 2, R.maxZ),
    seg(P.minX, wallZFront, -DOOR_HALF, wallZFront),
    seg(DOOR_HALF, wallZFront, P.maxX, wallZFront),
    // Furniture.
    box(BED_LOCAL.x, BED_LOCAL.z, BED_LOCAL.width, BED_LOCAL.length),
    box(CHEST_LOCAL.x, CHEST_LOCAL.z, CHEST_LOCAL.w, CHEST_LOCAL.d),
    box(TABLE_LOCAL.x, TABLE_LOCAL.z, TABLE_LOCAL.w, TABLE_LOCAL.d),
  ];
}

// ---------------------------------------------------------------- geometry

type Parts = THREE.BufferGeometry[];

/** A wall panel between two local points along x or z, from y0 to y1. */
function wall(parts: Parts, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, color: string, rng: () => number): void {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
  if (len < 0.01 || y1 - y0 < 0.01) return;
  const geo = alongX ? new THREE.BoxGeometry(len, y1 - y0, WALL_T) : new THREE.BoxGeometry(WALL_T, y1 - y0, len);
  parts.push(paint(geo, color, { position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] }, 0.04, rng));
}

/** The four walls between two heights, with the door gap in the front wall. */
function walls(parts: Parts, y0: number, y1: number, rng: () => number): void {
  const R = ROOM;
  const t = WALL_T / 2;
  wall(parts, R.minX, R.minZ + t, R.maxX, R.minZ + t, y0, y1, BAMBOO_WALL, rng);
  wall(parts, R.minX + t, R.minZ, R.minX + t, R.maxZ, y0, y1, BAMBOO_WALL, rng);
  wall(parts, R.maxX - t, R.minZ, R.maxX - t, R.maxZ, y0, y1, BAMBOO_WALL, rng);
  const fz = R.maxZ - t;
  wall(parts, R.minX, fz, -DOOR_HALF, fz, y0, Math.min(y1, WALL_TOP), BAMBOO_WALL, rng);
  wall(parts, DOOR_HALF, fz, R.maxX, fz, y0, Math.min(y1, WALL_TOP), BAMBOO_WALL, rng);
  // Above the door.
  if (y1 > DOOR_TOP) wall(parts, -DOOR_HALF, fz, DOOR_HALF, fz, Math.max(y0, DOOR_TOP), y1, WOOD_DARK, rng);
}

/** Stilts, platform, veranda, steps, the lower walls and the room's furniture. */
function baseGeometry(): THREE.BufferGeometry {
  const rng = createRng(11);
  const parts: Parts = [];
  for (const sx of [-1, 0, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(paint(new THREE.CylinderGeometry(0.13, 0.15, 1.1, 6), WOOD_DARK, { position: [sx * (W / 2 - 0.3), 0.55, sz * (D / 2 - 0.3)] }));
    }
  }
  parts.push(paint(new THREE.BoxGeometry(W + 0.6, 0.22, D + 1.4), WOOD, { position: [0, FLOOR_Y - 0.11, 0.4] }, 0.05, rng));
  // Corner posts, full height (thin enough not to block the view inside).
  for (const sx of [-1, 1]) {
    for (const z of [ROOM.minZ + 0.05, ROOM.maxZ - 0.05]) {
      parts.push(paint(new THREE.BoxGeometry(0.2, WALL_TOP - FLOOR_Y + 0.05, 0.2), WOOD_DARK, { position: [sx * (ROOM.maxX - 0.05), (FLOOR_Y + WALL_TOP) / 2, z] }));
    }
  }
  walls(parts, FLOOR_Y - 0.01, CUT_Y, rng);
  // Door frame posts (low part).
  for (const sx of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.09, CUT_Y - FLOOR_Y, 0.14), WOOD_DARK, { position: [sx * (DOOR_HALF + 0.04), (FLOOR_Y + CUT_Y) / 2, ROOM.maxZ - WALL_T / 2] }));
  // Veranda railing with a gap for the steps.
  const railFrom = (W + 0.5) / 2;
  const railTo = STEPS.halfW + 0.05;
  for (const sx of [-1, 1]) {
    parts.push(paint(new THREE.BoxGeometry(railFrom - railTo, 0.08, 0.08), WOOD_DARK, { position: [(sx * (railFrom + railTo)) / 2, FLOOR_Y + 0.49, PLATFORM.maxZ - 0.1] }));
  }
  for (let i = -3; i <= 3; i++) {
    if (Math.abs(i) < 1) continue;
    parts.push(paint(new THREE.BoxGeometry(0.08, 0.55, 0.08), WOOD_DARK, { position: [i * 0.85, FLOOR_Y + 0.24, PLATFORM.maxZ - 0.1] }));
  }
  for (const sx of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.1, 0.62, 0.1), WOOD_DARK, { position: [sx * (STEPS.halfW + 0.05), FLOOR_Y + 0.27, PLATFORM.maxZ - 0.1] }));
  // Steps down to the path.
  for (let s = 0; s < STEP_COUNT; s++) {
    parts.push(paint(new THREE.BoxGeometry(STEPS.halfW * 2, 0.12, 0.38), WOOD, { position: [0, 0.98 - s * STEP_RISE, D / 2 + 1.35 + s * STEP_RUN] }));
  }
  // Inside: a woven mat, a low table with a lamp and a water jug, a chest.
  parts.push(paint(new THREE.BoxGeometry(2.2, 0.02, 1.6), MAT, { position: [0.55, FLOOR_Y + 0.01, -0.35] }, 0.06, rng));
  const T = TABLE_LOCAL;
  parts.push(paint(new THREE.BoxGeometry(T.w, 0.06, T.d), WOOD, { position: [T.x, FLOOR_Y + T.h, T.z] }, 0.04, rng));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.06, T.h, 0.06), WOOD_DARK, { position: [T.x + sx * (T.w / 2 - 0.06), FLOOR_Y + T.h / 2, T.z + sz * (T.d / 2 - 0.06)] }));
  parts.push(paint(new THREE.CylinderGeometry(0.07, 0.09, 0.12, 7), '#b5653a', { position: [T.x - 0.22, FLOOR_Y + T.h + 0.09, T.z] }));
  parts.push(paint(new THREE.SphereGeometry(0.035, 5, 4), '#ffd27a', { position: [T.x - 0.22, FLOOR_Y + T.h + 0.18, T.z] }));
  parts.push(paint(new THREE.SphereGeometry(0.12, 7, 5), '#a4552e', { position: [T.x + 0.2, FLOOR_Y + T.h + 0.14, T.z + 0.05], scale: [1, 1.1, 1] }));
  const C = CHEST_LOCAL;
  parts.push(paint(new THREE.BoxGeometry(C.w, C.h, C.d), WOOD, { position: [C.x, FLOOR_Y + C.h / 2, C.z] }, 0.05, rng));
  parts.push(paint(new THREE.BoxGeometry(C.w + 0.04, 0.06, C.d + 0.04), WOOD_DARK, { position: [C.x, FLOOR_Y + C.h, C.z] }));
  return mergeParts(parts);
}

/** The bed frame, mattress and pillow (its own mesh, so it can be tapped). */
function bedGeometry(): THREE.BufferGeometry {
  const rng = createRng(29);
  const parts: Parts = [];
  const { width: w, length: l, mattressTop } = BED_LOCAL;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.08, 0.3, 0.08), WOOD_DARK, { position: [sx * (w / 2 - 0.05), 0.15, sz * (l / 2 - 0.05)] }));
  parts.push(paint(new THREE.BoxGeometry(w, 0.1, l), WOOD, { position: [0, 0.35, 0] }, 0.04, rng));
  parts.push(paint(new THREE.BoxGeometry(w - 0.08, mattressTop - 0.4, l - 0.08), MATTRESS, { position: [0, (0.4 + mattressTop) / 2, 0] }, 0.03, rng));
  parts.push(paint(new THREE.BoxGeometry(w, 0.62, 0.06), WOOD_DARK, { position: [0, 0.6, -l / 2 + 0.03] }));
  parts.push(paint(new THREE.BoxGeometry(w, 0.32, 0.05), WOOD_DARK, { position: [0, 0.45, l / 2 - 0.025] }));
  parts.push(paint(new THREE.BoxGeometry(0.62, 0.1, 0.3), PILLOW, { position: [0, mattressTop + 0.05, -l / 2 + 0.25] }, 0.03, rng));
  return mergeParts(parts);
}

/** The blanket folded at the foot of the bed (by day) or spread over the sleeper. */
function blanketGeometry(spread: boolean): THREE.BufferGeometry {
  const { width: w, length: l, mattressTop } = BED_LOCAL;
  if (!spread) {
    return mergeParts([
      paint(new THREE.BoxGeometry(w - 0.16, 0.1, 0.42), BATIK, { position: [0, mattressTop + 0.05, l / 2 - 0.32] }),
      paint(new THREE.BoxGeometry(w - 0.14, 0.03, 0.08), BATIK_BAND, { position: [0, mattressTop + 0.1, l / 2 - 0.2] }),
    ]);
  }
  // A half-cylinder along the bed from the chest to the foot: a body under a blanket.
  const from = -0.28;
  const to = l / 2 + 0.02;
  const len = to - from;
  const centre = (from + to) / 2;
  const hump = new THREE.CylinderGeometry(w / 2, w / 2, len, 12, 1, false, -Math.PI / 2, Math.PI);
  return mergeParts([
    paint(hump, BATIK, { position: [0, mattressTop - 0.02, centre], rotation: [-Math.PI / 2, 0, 0] }, 0.03, createRng(31)),
    paint(new THREE.CylinderGeometry(w / 2 + 0.01, w / 2 + 0.01, 0.1, 12, 1, false, -Math.PI / 2, Math.PI), BATIK_BAND, { position: [0, mattressTop - 0.02, from + 0.12], rotation: [-Math.PI / 2, 0, 0] }),
  ]);
}

/** Upper walls, windows, the door leaf: what fades when the farmer is inside. */
function upperGeometry(): THREE.BufferGeometry {
  const rng = createRng(13);
  const parts: Parts = [];
  walls(parts, CUT_Y, WALL_TOP, rng);
  const fz = ROOM.maxZ;
  for (const sx of [-1, 1]) {
    parts.push(paint(new THREE.BoxGeometry(0.85, 0.7, 0.08), '#3a2a1c', { position: [sx * 1.55, FLOOR_Y + 1.35, fz + 0.01] }));
    parts.push(paint(new THREE.BoxGeometry(0.4, 0.78, 0.06), WOOD, { position: [sx * 1.55 - 0.66, FLOOR_Y + 1.35, fz + 0.05], rotation: [0, sx * 0.5, 0] }));
    // A window on each side wall too.
    parts.push(paint(new THREE.BoxGeometry(0.08, 0.6, 0.8), '#3a2a1c', { position: [sx * (ROOM.maxX + 0.01), FLOOR_Y + 1.35, -0.4] }));
    // Door frame posts (upper part).
    parts.push(paint(new THREE.BoxGeometry(0.09, DOOR_TOP - CUT_Y, 0.14), WOOD_DARK, { position: [sx * (DOOR_HALF + 0.04), (CUT_Y + DOOR_TOP) / 2, fz - WALL_T / 2] }));
  }
  // The door stands open against the inside of the front wall.
  parts.push(paint(new THREE.BoxGeometry(0.06, DOOR_TOP - FLOOR_Y - 0.04, 1.0), WOOD_DARK, { position: [DOOR_HALF + 0.05, (FLOOR_Y + DOOR_TOP) / 2, fz - WALL_T - 0.52] }));
  return mergeParts(parts);
}

/** Two-tier roof in the spirit of a joglo. */
function roofGeometry(): THREE.BufferGeometry {
  const rng = createRng(17);
  return mergeParts([
    paint(new THREE.ConeGeometry(4.6, 1.5, 4, 1), THATCH, { position: [0, 3.95, -0.05], rotation: [0, Math.PI / 4, 0], scale: [1.08, 1, 0.92] }, 0.06, rng),
    paint(new THREE.ConeGeometry(2.5, 2.0, 4, 1), THATCH_LIGHT, { position: [0, 5.2, -0.05], rotation: [0, Math.PI / 4, 0], scale: [1.1, 1, 0.9] }, 0.06, rng),
    paint(new THREE.BoxGeometry(0.12, 0.6, 0.12), WOOD_DARK, { position: [0, 6.35, -0.05] }),
  ]);
}

/** Seconds for the roof and upper walls to fade out or back in. */
const FADE_SECONDS = 0.3;

/**
 * The farmhouse in the scene. `setOpen(true)` while the farmer is up on the house fades the
 * roof and upper walls (and takes them out of the camera's way); `setSleeping` swaps the
 * folded blanket for one spread over the sleeper and leaves the farmer's hat on the chest.
 */
export class Farmhouse {
  readonly group = new THREE.Group();
  readonly bed: THREE.Mesh;
  private readonly fading: THREE.Mesh[];
  private readonly fadeMaterial: THREE.MeshStandardMaterial;
  private readonly blanketFolded: THREE.Mesh;
  private readonly blanketSpread: THREE.Mesh;
  private readonly hat: THREE.Mesh;
  private openness = 0;
  private target = 0;
  private occluderList: THREE.Object3D[];

  constructor(cache: AssetCache, hatGeometry: () => THREE.BufferGeometry) {
    this.group.name = 'farmhouse';
    this.group.position.set(HOUSE.x, 0, HOUSE.z);
    this.group.rotation.y = HOUSE_ROT;
    const mat = cache.lowPoly;
    // Its own copy of the material so fading the roof touches nothing else.
    this.fadeMaterial = cache.material('lowpoly-fade', () => {
      const m = createLowPolyMaterial();
      m.transparent = true;
      return m;
    });
    const mesh = (key: string, build: () => THREE.BufferGeometry, material: THREE.Material = mat): THREE.Mesh => {
      const m = new THREE.Mesh(cache.geometry(key, build), material);
      m.castShadow = true;
      m.receiveShadow = true;
      m.name = key;
      this.group.add(m);
      return m;
    };
    mesh('house:base', baseGeometry);
    this.bed = mesh('house:bed', bedGeometry);
    this.bed.position.set(BED_LOCAL.x, FLOOR_Y, BED_LOCAL.z);
    this.bed.rotation.y = BED_LOCAL.rotY;
    this.blanketFolded = mesh('house:blanket-folded', () => blanketGeometry(false));
    this.blanketSpread = mesh('house:blanket-spread', () => blanketGeometry(true));
    for (const b of [this.blanketFolded, this.blanketSpread]) {
      b.position.copy(this.bed.position);
      b.rotation.y = BED_LOCAL.rotY;
    }
    this.blanketSpread.visible = false;
    this.hat = mesh('house:hat', hatGeometry);
    this.hat.position.set(CHEST_LOCAL.x, FLOOR_Y + CHEST_LOCAL.h + 0.04, CHEST_LOCAL.z);
    this.hat.rotation.set(0, 0.6, 0);
    this.hat.visible = false;
    this.fading = [mesh('house:upper', upperGeometry, this.fadeMaterial), mesh('house:roof', roofGeometry, this.fadeMaterial)];
    // Name plaque hung on the outside of the veranda railing, left of the steps.
    const plaque = namePlaque(BUILDING_INFO.farmhouse.name, BUILDING_INFO.farmhouse.purpose, 1.3, 0.36);
    if (plaque) {
      plaque.position.set(-1.7, FLOOR_Y + 0.26, PLATFORM.maxZ - 0.1 + 0.065);
      this.group.add(plaque);
    }
    this.occluderList = [...this.fading];
    for (const o of this.group.children) {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    }
    this.group.updateMatrixWorld(true);
  }

  /** Meshes the camera should not pass through right now (none while the house is open). */
  get occluders(): readonly THREE.Object3D[] {
    return this.occluderList;
  }

  get isOpen(): boolean {
    return this.target === 1;
  }

  setOpen(open: boolean): void {
    this.target = open ? 1 : 0;
    // Out of the camera's way at once when opening; back in once fully closed again.
    if (open) this.occluderList = [];
  }

  setSleeping(sleeping: boolean): void {
    this.blanketSpread.visible = sleeping;
    this.blanketFolded.visible = !sleeping;
  }

  /** The farmer's hat waits on the chest while they sleep. */
  setHatOnChest(onChest: boolean): void {
    this.hat.visible = onChest;
  }

  update(dt: number): void {
    if (this.openness === this.target) return;
    const step = dt / FADE_SECONDS;
    this.openness = this.target > this.openness ? Math.min(this.target, this.openness + step) : Math.max(this.target, this.openness - step);
    const opacity = 1 - this.openness;
    this.fadeMaterial.opacity = opacity;
    this.fadeMaterial.depthWrite = opacity > 0.98;
    for (const m of this.fading) {
      m.visible = opacity > 0.01;
      m.castShadow = opacity > 0.5;
    }
    if (this.openness === 0) this.occluderList = [...this.fading];
  }
}
