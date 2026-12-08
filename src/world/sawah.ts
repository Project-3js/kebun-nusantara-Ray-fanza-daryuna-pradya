import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetCache } from '../assets/AssetCache';
import { FIELD, SAWAH_CENTRE } from '../config/gameConfig';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import type { Point2 } from './colliders';
import { animalGeometry } from './structureModels';
import { POND, SAWAH } from './layout';
import { terrainHeight } from './terrain';

/**
 * The rice paddies' setting (v1.4, reworked in v1.7). Two terraces step down towards the
 * embung, faced with stone where they meet, with narrow earthen dikes (pematang) between the
 * paddies. Where the water goes is drawn as it works:
 *
 * - In the rainy season the paddies are rain-fed (sawah tadah hujan): the dikes hold the rain,
 *   and the overflow runs through notches from paddy to paddy, down the stone step to the lower
 *   terrace, and out through a bamboo chute into the embung.
 * - In the dry season nothing comes by itself. A small diesel pump on the embung's bank lifts
 *   the water kept there through a hose up to the upper terrace, and from there it takes the
 *   same way down. (v1.4's bamboo pipe from a "spring" is gone: it ran uphill.)
 *
 * Around them: a saung on stilts over the embung, a scarecrow, the tali kaleng (ropes of cans
 * across the paddies, pulled from a post north of them to scare birds off), egrets in flooded
 * paddies, lotus on the embung, the flock of bondol when one comes, and the farmer's ducks.
 * Everything stands where nothing could ever be built (see noBuildAt), so no saved building is
 * in its way. The paddies themselves (mud, water and rice) are drawn by the plot renderer.
 */

const STEP = FIELD.plotSize + FIELD.gap;
const HALF = FIELD.plotSize / 2;
/** Plot centres. */
const COLS = [-1, 0, 1].map((c) => SAWAH_CENTRE.x + c * STEP);
const ROWS = [SAWAH_CENTRE.z - STEP / 2, SAWAH_CENTRE.z + STEP / 2];
const BANK = '#5f8a37';
const SHOULDER = '#6f5a3a';
const CROWN = '#6f9b3e';
const BAMBOO = '#b9a24c';
const BAMBOO_DARK = '#8f7c34';
const HOSE = '#2f4a3a';

/** The embung's water level by season (v1.7): lower in the dry season, when the pump draws on it. */
export const EMBUNG_LEVEL = { rainy: -0.62, dry: -0.92 } as const;

/**
 * The farmer can't walk into the embung (v1.7; before, they walked in under the water). The
 * circle keeps them on dry ground in every season.
 */
export const POND_COLLIDER = { kind: 'circle' as const, x: POND.x, z: POND.z, r: 3.2 };

/** The pump on the embung's north-west bank, and where the farmer stands to start it. */
export const PUMP = { x: 17.4, z: 16.6, stand: { x: 16.85, z: 16.0 } } as const;
/** The post the tali kaleng is pulled from, north of the paddies, and where the farmer stands. */
export const ROPE_POST = { x: SAWAH_CENTRE.x, z: SAWAH.minZ - 0.6, stand: { x: SAWAH_CENTRE.x, z: SAWAH.minZ - 1.35 } } as const;

const TERRACES = [
  { level: SAWAH.upper, minZ: SAWAH.minZ, maxZ: SAWAH.splitZ, row: ROWS[0]! },
  { level: SAWAH.lower, minZ: SAWAH.splitZ, maxZ: SAWAH.maxZ, row: ROWS[1]! },
] as const;
/** The dikes between and beside the columns of paddies (x ranges). */
const X_DIKES: ReadonlyArray<readonly [number, number]> = [
  [SAWAH.minX, COLS[0]! - HALF],
  [COLS[0]! + HALF, COLS[1]! - HALF],
  [COLS[1]! + HALF, COLS[2]! - HALF],
  [COLS[2]! + HALF, SAWAH.maxX],
];
const dikeMid = (d: readonly [number, number]): number => (d[0] + d[1]) / 2;

/**
 * Notches: gaps in a dike's crown where water passes. Level ones join paddies on a terrace;
 * the step ones spill over the stone face to the paddy below; the drain lets the lower
 * terrace out into the chute to the embung.
 */
type Notch = { axis: 'x' | 'z'; x: number; z: number; level: number; drop: number };
const NOTCH_W = 0.24;
const NOTCHES: readonly Notch[] = [
  // Upper terrace: from the east paddy (where the pump's hose comes in) westwards.
  { axis: 'x', x: dikeMid(X_DIKES[2]!), z: ROWS[0]! - 0.45, level: SAWAH.upper, drop: 0 },
  { axis: 'x', x: dikeMid(X_DIKES[1]!), z: ROWS[0]! - 0.45, level: SAWAH.upper, drop: 0 },
  // Down the step, one for each column.
  ...COLS.map((x): Notch => ({ axis: 'z', x: x - 0.4, z: SAWAH.splitZ, level: SAWAH.upper, drop: SAWAH.upper - SAWAH.lower })),
  // Lower terrace: eastwards, to the drain.
  { axis: 'x', x: dikeMid(X_DIKES[1]!), z: ROWS[1]! + 0.55, level: SAWAH.lower, drop: 0 },
  { axis: 'x', x: dikeMid(X_DIKES[2]!), z: ROWS[1]! + 0.55, level: SAWAH.lower, drop: 0 },
];
const DRAIN = { x: COLS[2]! + 0.8, z: SAWAH.maxZ - 0.22 };
const CHUTE_END = { x: 19.4, z: 16.1 };

/** Rope poles on the dikes and how the tali kaleng runs between them (pole heights above the dike). */
const ROPE_HEIGHT = 1.3;
const POLES: ReadonlyArray<{ x: number; z: number; level: number }> = [
  { x: SAWAH_CENTRE.x, z: (SAWAH.minZ + ROWS[0]! - HALF) / 2, level: SAWAH.upper },
  { x: SAWAH_CENTRE.x, z: SAWAH.splitZ - 0.15, level: SAWAH.upper },
  { x: SAWAH_CENTRE.x, z: (ROWS[1]! + HALF + SAWAH.maxZ) / 2, level: SAWAH.lower },
  ...X_DIKES.map((d) => ({ x: dikeMid(d), z: ROWS[0]!, level: SAWAH.upper })),
  ...X_DIKES.map((d) => ({ x: dikeMid(d), z: ROWS[1]!, level: SAWAH.lower })),
];
const SCARECROW = { x: dikeMid(X_DIKES[1]!), z: SAWAH.splitZ - 0.15 };
const SAUNG = { x: 21.45, z: 17.25 };

const DIKE_TOP = 0.14;
const SHOULDER_TOP = 0.05;

type Parts = THREE.BufferGeometry[];

function box(parts: Parts, color: string, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, rng: () => number, variation = 0.06): void {
  if (maxX - minX < 1e-3 || maxZ - minZ < 1e-3 || maxY - minY < 1e-3) return;
  parts.push(paint(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), color, { position: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2] }, variation, rng));
}

/** A thin bar (rope, hose, bamboo) from a to b. */
function bar(parts: Parts, color: string, a: THREE.Vector3, b: THREE.Vector3, r: number, rng: () => number, sides = 5): void {
  const len = a.distanceTo(b);
  if (len < 1e-4) return;
  const g = new THREE.CylinderGeometry(r, r, len, sides);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  parts.push(paint(g, color, { position: [mid.x, mid.y, mid.z], rotation: [e.x, e.y, e.z] }, 0.05, rng));
}

/** Pieces of a crown between gaps (notches) along it. */
function segments(from: number, to: number, gaps: readonly number[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let start = from;
  for (const g of [...gaps].sort((a, b) => a - b)) {
    if (g - NOTCH_W / 2 > start) out.push([start, g - NOTCH_W / 2]);
    start = Math.max(start, g + NOTCH_W / 2);
  }
  if (to > start) out.push([start, to]);
  return out;
}

function terracesGeometry(): THREE.BufferGeometry {
  const rng = createRng(1404);
  const parts: Parts = [];
  for (const t of TERRACES) {
    // The earth block, reaching down below the surrounding ground.
    box(parts, BANK, SAWAH.minX, SAWAH.maxX, -0.9, t.level - 0.03, t.minZ, t.maxZ, rng, 0.08);
    const shoulder = t.level + SHOULDER_TOP;
    const crown = t.level + DIKE_TOP;
    // Dikes across the terrace (between the columns), and along it (in front of and behind its
    // row): a low muddy shoulder the full width, a narrow grassed crown along the middle.
    for (const d of X_DIKES) {
      box(parts, SHOULDER, d[0], d[1], t.level - 0.04, shoulder, t.minZ, t.maxZ, rng, 0.08);
      const mid = dikeMid(d);
      const w = Math.min(0.3, (d[1] - d[0]) * 0.62);
      const gaps = NOTCHES.filter((n) => n.axis === 'x' && n.level === t.level && Math.abs(n.x - mid) < 0.05).map((n) => n.z);
      for (const [a, b] of segments(t.minZ, t.maxZ, gaps)) box(parts, CROWN, mid - w / 2, mid + w / 2, shoulder - 0.01, crown, a, b, rng, 0.1);
    }
    const along: Array<readonly [number, number]> = [
      [t.minZ, t.row - HALF],
      [t.row + HALF, t.maxZ],
    ];
    for (const d of along) {
      box(parts, SHOULDER, SAWAH.minX, SAWAH.maxX, t.level - 0.04, shoulder, d[0], d[1], rng, 0.08);
      // The step between the terraces: the crown on the upper side only.
      if (t.level === SAWAH.lower && d[0] === SAWAH.splitZ) continue;
      const mid = (d[0] + d[1]) / 2;
      const w = Math.min(0.3, (d[1] - d[0]) * 0.75);
      const gaps = [...NOTCHES.filter((n) => n.axis === 'z' && n.level === t.level && Math.abs(n.z - (t.level === SAWAH.upper ? SAWAH.splitZ : -1)) < 0.05 && d[1] === SAWAH.splitZ).map((n) => n.x), ...(t.level === SAWAH.lower && d[1] === SAWAH.maxZ ? [DRAIN.x] : [])];
      for (const [a, b] of segments(SAWAH.minX, SAWAH.maxX, gaps)) box(parts, CROWN, a, b, shoulder - 0.01, crown, mid - w / 2, mid + w / 2, rng, 0.1);
    }
    // Grass along the crowns.
    for (let i = 0; i < 46; i++) {
      const onX = rng() < 0.5;
      const x = onX ? dikeMid(X_DIKES[Math.floor(rng() * X_DIKES.length)]!) + (rng() - 0.5) * 0.18 : SAWAH.minX + 0.2 + rng() * (SAWAH.maxX - SAWAH.minX - 0.4);
      const zs = onX ? [t.minZ + 0.2 + rng() * (t.maxZ - t.minZ - 0.4)] : [(along[0]![0] + along[0]![1]) / 2, (along[1]![0] + along[1]![1]) / 2];
      const z = zs[Math.floor(rng() * zs.length)]! + (rng() - 0.5) * 0.12;
      if (NOTCHES.some((n) => Math.hypot(n.x - x, n.z - z) < 0.3) || Math.hypot(DRAIN.x - x, DRAIN.z - z) < 0.3) continue;
      if (t.level === SAWAH.lower && !onX && z < SAWAH.splitZ + 0.35) continue;
      parts.push(paint(new THREE.ConeGeometry(0.035, 0.16 + rng() * 0.12, 3), rng() > 0.5 ? '#5f8f35' : '#86ad4a', { position: [x, crown + 0.07, z], rotation: [(rng() - 0.5) * 0.5, 0, (rng() - 0.5) * 0.5] }, 0.1, rng));
    }
  }
  // The stone face of the step between the terraces (talud), in courses of rough blocks.
  const stones = ['#8a8577', '#7b766a', '#9a9384', '#6f6a60', '#857c6c'];
  const bottom = SAWAH.lower + SHOULDER_TOP - 0.01;
  const top = SAWAH.upper + DIKE_TOP;
  const courses = 3;
  const h = (top - bottom) / courses;
  for (let c = 0; c < courses; c++) {
    let x = SAWAH.minX + (c % 2 ? -0.12 : 0);
    while (x < SAWAH.maxX) {
      const w = 0.22 + rng() * 0.18;
      const x0 = Math.max(SAWAH.minX, x);
      const x1 = Math.min(SAWAH.maxX, x + w - 0.015);
      const notched = NOTCHES.some((n) => n.axis === 'z' && x1 > n.x - NOTCH_W / 2 && x0 < n.x + NOTCH_W / 2) && c === courses - 1;
      if (!notched) box(parts, stones[Math.floor(rng() * stones.length)]!, x0, x1, bottom + c * h + 0.006, bottom + (c + 1) * h - 0.006, SAWAH.splitZ - 0.02, SAWAH.splitZ + 0.05 + rng() * 0.03, rng, 0.05);
      x += w;
    }
  }
  return mergeParts(parts);
}

/** Points along a sagging span, for ropes and hoses. */
function sag(a: THREE.Vector3, b: THREE.Vector3, depth: number, n: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push(a.clone().lerp(b, t).add(new THREE.Vector3(0, -depth * 4 * t * (1 - t), 0)));
  }
  return out;
}

function polyline(parts: Parts, color: string, points: readonly THREE.Vector3[], r: number, rng: () => number, sides = 5): void {
  for (let i = 1; i < points.length; i++) bar(parts, color, points[i - 1]!, points[i]!, r, rng, sides);
}

/** The pump's body (engine, tank, pump housing) on its pallet; the flywheel turns separately. */
function pumpGeometry(base: number): THREE.BufferGeometry {
  const rng = createRng(1707);
  const parts: Parts = [];
  // A pallet of planks, level on the bank.
  for (let i = 0; i < 4; i++) box(parts, '#7a5a36', -0.36, 0.36, base - 0.08, base - 0.02, -0.25 + i * 0.165 - 0.07, -0.25 + i * 0.165 + 0.07, rng, 0.08);
  box(parts, '#5e4228', -0.38, 0.38, base - 0.2, base - 0.08, -0.06, 0.06, rng, 0.05);
  // The engine block (red, like the small diesels on Indonesian farms), its tank and exhaust.
  box(parts, '#b8322a', -0.22, 0.14, base, base + 0.3, -0.16, 0.16, rng, 0.04);
  box(parts, '#d8d0b8', -0.2, 0.06, base + 0.3, base + 0.42, -0.1, 0.1, rng, 0.03);
  box(parts, '#2a2a2a', -0.12, -0.04, base + 0.42, base + 0.45, -0.04, 0.04, rng, 0.02);
  parts.push(paint(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6), '#2a2a2a', { position: [0.08, base + 0.42, -0.13] }, 0.02, rng));
  // The pump housing beside it, with the suction and outlet nozzles.
  parts.push(paint(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 9), '#7c8288', { position: [0.24, base + 0.13, 0], rotation: [0, 0, Math.PI / 2] }, 0.04, rng));
  parts.push(paint(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 7), '#5f646a', { position: [0.24, base + 0.13, 0.15], rotation: [Math.PI / 2, 0, 0] }, 0.04, rng));
  parts.push(paint(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 7), '#5f646a', { position: [0.24, base + 0.28, 0] }, 0.04, rng));
  return mergeParts(parts);
}

function flywheelGeometry(): THREE.BufferGeometry {
  const rng = createRng(1708);
  const parts: Parts = [paint(new THREE.CylinderGeometry(0.13, 0.13, 0.035, 12), '#3a3a3a', { rotation: [0, 0, Math.PI / 2] }, 0.03, rng)];
  for (let i = 0; i < 3; i++) parts.push(paint(new THREE.BoxGeometry(0.04, 0.24, 0.035), '#c9c2b0', { rotation: [i * (Math.PI / 3), 0, 0] }, 0.03, rng));
  return mergeParts(parts);
}

/** Where the pump's hose reaches the upper terrace, pouring into its east paddy. */
const OUTLET = new THREE.Vector3(X_DIKES[2]![1] - 0.07, SAWAH.upper + 0.24, ROWS[0]! + 0.45);

/** Hoses, the drain chute, the rope post and poles, the saung: everything that stands still. */
function propsGeometry(): THREE.BufferGeometry {
  const rng = createRng(1709);
  const parts: Parts = [];
  const g = (x: number, z: number): number => terrainHeight(x, z);
  const pumpBase = pumpBaseHeight();
  // Suction hose from the pump down into the embung (deep enough for the dry season), and the
  // delivery hose up the bank, along the shoulder of the dike between the middle and east
  // columns, up the stone step, to the upper east paddy.
  const dir = new THREE.Vector2(POND.x - PUMP.x, POND.z - PUMP.z).normalize();
  const intake = new THREE.Vector3(POND.x - dir.x * 1.5, EMBUNG_LEVEL.dry - 0.2, POND.z - dir.y * 1.5);
  const nozzle = pumpLocal(0.24, pumpBase + 0.13, 0.22);
  // Lying on the bank down to the water, then under it.
  const suction: THREE.Vector3[] = [nozzle];
  for (let i = 1; i <= 8; i++) {
    const p = nozzle.clone().lerp(intake, i / 8);
    // (The terrain's mesh lies a little above its height function in the embung's hollow.)
    p.y = i === 8 ? intake.y : Math.max(g(p.x, p.z) + 0.13, Math.min(p.y, EMBUNG_LEVEL.dry - 0.15));
    suction.push(p);
  }
  polyline(parts, HOSE, suction, 0.04, rng, 6);
  polyline(parts, HOSE, hosePath(), 0.045, rng, 6);
  const hx = HOSE_X;
  const lowY = SAWAH.lower + SHOULDER_TOP + 0.04;
  const upY = SAWAH.upper + SHOULDER_TOP + 0.04;
  // Pegs holding the hose on the dike.
  for (const z of [SAWAH.maxZ - 0.6, ROWS[1]!, SAWAH.splitZ + 0.5, ROWS[0]!]) box(parts, '#6a4a2a', hx - 0.08, hx - 0.05, (z > SAWAH.splitZ ? lowY : upY) - 0.08, (z > SAWAH.splitZ ? lowY : upY) + 0.06, z - 0.015, z + 0.015, rng, 0.05);

  // The drain chute: a split bamboo from the lower terrace's notch down into the embung, on two
  // forked sticks.
  const a = new THREE.Vector3(DRAIN.x, SAWAH.lower + SHOULDER_TOP, DRAIN.z + 0.2);
  const b = new THREE.Vector3(CHUTE_END.x, EMBUNG_LEVEL.rainy + 0.06, CHUTE_END.z);
  const along = b.clone().sub(a);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const p0 = a.clone().addScaledVector(along, i / n);
    const p1 = a.clone().addScaledVector(along, (i + 1) / n);
    const side = new THREE.Vector3(-along.z, 0, along.x).normalize().multiplyScalar(0.07);
    bar(parts, BAMBOO, p0.clone().add(new THREE.Vector3(0, -0.03, 0)), p1.clone().add(new THREE.Vector3(0, -0.03, 0)), 0.045, rng, 6);
    bar(parts, BAMBOO_DARK, p0.clone().add(side), p1.clone().add(side), 0.018, rng, 4);
    bar(parts, BAMBOO_DARK, p0.clone().sub(side), p1.clone().sub(side), 0.018, rng, 4);
  }
  for (const t of [0.35, 0.75]) {
    const p = a.clone().addScaledVector(along, t);
    const ground = g(p.x, p.z);
    bar(parts, '#6a4a2a', new THREE.Vector3(p.x, ground - 0.1, p.z), new THREE.Vector3(p.x, p.y - 0.05, p.z), 0.022, rng, 4);
  }

  // The tali kaleng's post north of the paddies: two bamboo uprights and a bar, the rope's end
  // hanging with a wooden handle.
  const py = g(ROPE_POST.x, ROPE_POST.z);
  for (const s of [-1, 1]) bar(parts, BAMBOO, new THREE.Vector3(ROPE_POST.x + s * 0.22, py - 0.1, ROPE_POST.z), new THREE.Vector3(ROPE_POST.x + s * 0.22, py + 1.32, ROPE_POST.z), 0.035, rng, 6);
  bar(parts, BAMBOO_DARK, new THREE.Vector3(ROPE_POST.x - 0.28, py + 1.18, ROPE_POST.z), new THREE.Vector3(ROPE_POST.x + 0.28, py + 1.18, ROPE_POST.z), 0.03, rng, 6);
  // Poles on the dikes.
  for (const p of POLES) bar(parts, BAMBOO, new THREE.Vector3(p.x, p.level + DIKE_TOP - 0.2, p.z), new THREE.Vector3(p.x, p.level + DIKE_TOP + ROPE_HEIGHT + 0.06, p.z), 0.025, rng, 5);

  // The saung over the embung: a bamboo floor on stilts, a railing, a thatched roof.
  const sy = 0.32;
  const sh = 0.78;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    bar(parts, BAMBOO_DARK, new THREE.Vector3(SAUNG.x + sx * sh, -1.7, SAUNG.z + sz * sh), new THREE.Vector3(SAUNG.x + sx * sh, sy + 1.6, SAUNG.z + sz * sh), 0.05, rng, 6);
  }
  for (let i = 0; i < 9; i++) bar(parts, i % 2 ? '#c8b061' : BAMBOO, new THREE.Vector3(SAUNG.x - sh - 0.08, sy, SAUNG.z - sh + i * (sh * 2) / 8), new THREE.Vector3(SAUNG.x + sh + 0.08, sy, SAUNG.z - sh + i * (sh * 2) / 8), 0.045, rng, 5);
  for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1]] as const) {
    for (const hgt of [0.38, 0.62]) bar(parts, BAMBOO, new THREE.Vector3(SAUNG.x + x0 * sh, sy + hgt, SAUNG.z + z0 * sh), new THREE.Vector3(SAUNG.x + x1 * sh, sy + hgt, SAUNG.z + z1 * sh), 0.025, rng, 5);
  }
  const roof = new THREE.ConeGeometry(1.5, 0.95, 4, 1);
  parts.push(paint(roof, '#9a7a45', { position: [SAUNG.x, sy + 2.05, SAUNG.z], rotation: [0, Math.PI / 4, 0] }, 0.08, rng));
  parts.push(paint(new THREE.ConeGeometry(0.18, 0.3, 4), '#6f5530', { position: [SAUNG.x, sy + 2.6, SAUNG.z], rotation: [0, Math.PI / 4, 0] }, 0.05, rng));
  // A bamboo ladder down to the water on the west side, for a boat (and a fish trap tied to it).
  for (const s of [-1, 1]) bar(parts, BAMBOO_DARK, new THREE.Vector3(SAUNG.x - sh - 0.05, sy, SAUNG.z + s * 0.2), new THREE.Vector3(SAUNG.x - sh - 0.35, -0.9, SAUNG.z + s * 0.2), 0.022, rng, 4);
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    const x = THREE.MathUtils.lerp(SAUNG.x - sh - 0.05, SAUNG.x - sh - 0.35, t);
    const y = THREE.MathUtils.lerp(sy, -0.9, t);
    bar(parts, BAMBOO, new THREE.Vector3(x, y, SAUNG.z - 0.2), new THREE.Vector3(x, y, SAUNG.z + 0.2), 0.018, rng, 4);
  }
  return mergeParts(parts);
}

/** The hose's line along the dike between the middle and east columns (on its east shoulder). */
const HOSE_X = X_DIKES[2]![1] - 0.07;
/** Where the hose comes up the bank: between the embung's and the paddies' no-build ground. */
const HOSE_BANK = { x: 18.75, z: 15.4 };

/**
 * The pump's delivery hose: up the bank to the lower terrace's south dike, along its crown to
 * the dike between the middle and east columns, north on that dike's shoulder, up the stone
 * step and on to the upper east paddy, where it pours in.
 */
function hosePath(): THREE.Vector3[] {
  const g = (x: number, z: number): number => terrainHeight(x, z);
  const out = pumpLocal(0.24, pumpBaseHeight() + 0.36, 0);
  const crown = SAWAH.lower + DIKE_TOP + 0.04;
  const lowY = SAWAH.lower + SHOULDER_TOP + 0.04;
  const upY = SAWAH.upper + SHOULDER_TOP + 0.04;
  const southDike = (ROWS[1]! + HALF + SAWAH.maxZ) / 2;
  // Down from the outlet onto the ground, and along it to the bank, then up the bank's slope.
  const path: THREE.Vector3[] = [out, new THREE.Vector3(out.x, out.y + 0.1, out.z)];
  const from = { x: out.x + 0.15, z: out.z - 0.1 };
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const x = THREE.MathUtils.lerp(from.x, HOSE_BANK.x, t);
    const z = THREE.MathUtils.lerp(from.z, HOSE_BANK.z, t) + Math.sin(t * Math.PI) * 0.2;
    path.push(new THREE.Vector3(x, g(x, z) + 0.11, z));
  }
  for (let i = 1; i <= 4; i++) {
    const z = THREE.MathUtils.lerp(HOSE_BANK.z, SAWAH.maxZ + 0.02, i / 4);
    path.push(new THREE.Vector3(HOSE_BANK.x, Math.max(g(HOSE_BANK.x, z) + 0.1, i === 4 ? crown - 0.06 : -10), z));
  }
  return [
    ...path,
    new THREE.Vector3(HOSE_BANK.x, crown, SAWAH.maxZ - 0.05),
    new THREE.Vector3(HOSE_BANK.x - 0.05, crown, southDike),
    new THREE.Vector3(HOSE_X + 0.05, crown, southDike),
    new THREE.Vector3(HOSE_X, lowY, southDike - 0.25),
    new THREE.Vector3(HOSE_X, lowY, SAWAH.splitZ + 0.12),
    new THREE.Vector3(HOSE_X, upY + 0.02, SAWAH.splitZ + 0.02),
    new THREE.Vector3(HOSE_X, upY, SAWAH.splitZ - 0.2),
    new THREE.Vector3(HOSE_X, upY, OUTLET.z + 0.12),
    new THREE.Vector3(HOSE_X + 0.04, upY + 0.05, OUTLET.z),
    OUTLET.clone().add(new THREE.Vector3(0.12, -0.02, 0)),
  ];
}
/** A point given in the pump's own frame (x towards the water), in the world. */
function pumpLocal(lx: number, y: number, lz: number): THREE.Vector3 {
  const a = pumpYaw();
  return new THREE.Vector3(PUMP.x + lx * Math.cos(a) + lz * Math.sin(a), y, PUMP.z - lx * Math.sin(a) + lz * Math.cos(a));
}
function pumpYaw(): number {
  // Its long side along the bank, the housing towards the water.
  return Math.atan2(POND.x - PUMP.x, POND.z - PUMP.z) - Math.PI / 2;
}
function pumpBaseHeight(): number {
  let h = -Infinity;
  for (const [dx, dz] of [[-0.36, -0.25], [0.36, -0.25], [-0.36, 0.25], [0.36, 0.25]] as const) h = Math.max(h, terrainHeight(PUMP.x + dx, PUMP.z + dz));
  return h + 0.06;
}

/** The ropes and their cans (and a few plastic strips), which shake when pulled. */
function ropesGeometry(): THREE.BufferGeometry {
  const rng = createRng(1710);
  const parts: Parts = [];
  const top = (p: { x: number; z: number; level: number }): THREE.Vector3 => new THREE.Vector3(p.x, p.level + DIKE_TOP + ROPE_HEIGHT, p.z);
  const post = new THREE.Vector3(ROPE_POST.x, terrainHeight(ROPE_POST.x, ROPE_POST.z) + 1.18, ROPE_POST.z);
  const spans: Array<[THREE.Vector3, THREE.Vector3]> = [
    [post, top(POLES[0]!)],
    [top(POLES[0]!), top(POLES[1]!)],
    [top(POLES[1]!), top(POLES[2]!)],
  ];
  for (const row of [0, 1]) for (let i = 0; i < 3; i++) spans.push([top(POLES[3 + row * 4 + i]!), top(POLES[3 + row * 4 + i + 1]!)]);
  for (const [a, b] of spans) {
    const pts = sag(a, b, 0.1, 6);
    polyline(parts, '#d8c8a0', pts, 0.008, rng, 3);
    const len = a.distanceTo(b);
    const count = Math.floor(len / 0.55);
    for (let k = 1; k < count; k++) {
      const t = k / count;
      const p = a.clone().lerp(b, t).add(new THREE.Vector3(0, -0.1 * 4 * t * (1 - t), 0));
      const drop = 0.1 + rng() * 0.06;
      bar(parts, '#d8c8a0', p, p.clone().add(new THREE.Vector3(0, -drop, 0)), 0.004, rng, 3);
      if (rng() < 0.82) {
        parts.push(paint(new THREE.CylinderGeometry(0.035, 0.035, 0.085, 7), rng() < 0.6 ? '#b8bcc0' : '#a8743a', { position: [p.x, p.y - drop - 0.04, p.z] }, 0.12, rng));
      } else {
        parts.push(paint(new THREE.BoxGeometry(0.03, 0.18, 0.006), rng() < 0.5 ? '#d84a3a' : '#e8e0d0', { position: [p.x, p.y - drop - 0.06, p.z], rotation: [0, rng() * Math.PI, 0] }, 0.05, rng));
      }
    }
  }
  // The handle at the post.
  bar(parts, '#d8c8a0', post, post.clone().add(new THREE.Vector3(0, -0.35, 0)), 0.006, rng, 3);
  parts.push(paint(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 6), '#7a5230', { position: [post.x, post.y - 0.37, post.z], rotation: [0, 0, Math.PI / 2] }, 0.05, rng));
  return mergeParts(parts);
}

function scarecrowGeometry(): THREE.BufferGeometry {
  const rng = createRng(1711);
  const parts: Parts = [];
  const y0 = SAWAH.upper + DIKE_TOP;
  bar(parts, BAMBOO_DARK, new THREE.Vector3(0, y0 - 0.25, 0), new THREE.Vector3(0, y0 + 1.55, 0), 0.03, rng, 5);
  bar(parts, BAMBOO_DARK, new THREE.Vector3(-0.5, y0 + 1.15, 0), new THREE.Vector3(0.5, y0 + 1.15, 0), 0.025, rng, 5);
  // An old shirt, sleeves out, straw hands; a sack face under a caping.
  box(parts, '#3f6f9a', -0.2, 0.2, y0 + 0.72, y0 + 1.22, -0.1, 0.1, rng, 0.08);
  box(parts, '#3f6f9a', -0.48, -0.2, y0 + 1.07, y0 + 1.21, -0.07, 0.07, rng, 0.08);
  box(parts, '#3f6f9a', 0.2, 0.48, y0 + 1.07, y0 + 1.21, -0.07, 0.07, rng, 0.08);
  box(parts, '#5a4632', -0.14, 0.14, y0 + 0.5, y0 + 0.74, -0.08, 0.08, rng, 0.08);
  for (const s of [-1, 1]) parts.push(paint(new THREE.ConeGeometry(0.06, 0.16, 4), '#d8b862', { position: [s * 0.55, y0 + 1.13, 0], rotation: [0, 0, s * 1.5] }, 0.1, rng));
  parts.push(paint(new THREE.SphereGeometry(0.13, 7, 5), '#c8a46a', { position: [0, y0 + 1.36, 0] }, 0.06, rng));
  box(parts, '#2a2a2a', -0.07, -0.03, y0 + 1.38, y0 + 1.41, 0.11, 0.13, rng, 0.02);
  box(parts, '#2a2a2a', 0.03, 0.07, y0 + 1.38, y0 + 1.41, 0.11, 0.13, rng, 0.02);
  parts.push(paint(new THREE.ConeGeometry(0.34, 0.16, 10), '#cfa75a', { position: [0, y0 + 1.53, 0] }, 0.06, rng));
  return mergeParts(parts);
}

function egretGeometry(): THREE.BufferGeometry {
  const rng = createRng(1712);
  const white = '#f4f2ea';
  const parts: Parts = [
    paint(new THREE.SphereGeometry(0.1, 7, 5), white, { position: [0, 0.42, 0], scale: [0.8, 0.85, 1.5] }, 0.03, rng),
    paint(new THREE.CylinderGeometry(0.022, 0.03, 0.26, 5), white, { position: [0, 0.6, 0.12], rotation: [0.45, 0, 0] }, 0.03, rng),
    paint(new THREE.SphereGeometry(0.045, 6, 4), white, { position: [0, 0.73, 0.18] }, 0.03, rng),
    paint(new THREE.ConeGeometry(0.014, 0.13, 4), '#e8b830', { position: [0, 0.72, 0.28], rotation: [Math.PI / 2, 0, 0] }, 0.03, rng),
    paint(new THREE.ConeGeometry(0.05, 0.12, 4), white, { position: [0, 0.4, -0.17], rotation: [-Math.PI / 2 + 0.3, 0, 0] }, 0.03, rng),
  ];
  for (const s of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.007, 0.007, 0.36, 3), '#2a2a2a', { position: [s * 0.03, 0.18, 0] }, 0.02, rng));
  return mergeParts(parts);
}

/** A bondol (munia): brown with a dark head, wings out. */
function birdGeometry(): THREE.BufferGeometry {
  const rng = createRng(1713);
  return mergeParts([
    paint(new THREE.SphereGeometry(0.045, 6, 4), '#8a6a44', { scale: [0.8, 0.8, 1.3] }, 0.08, rng),
    paint(new THREE.SphereGeometry(0.03, 6, 4), '#2a2018', { position: [0, 0.025, 0.05] }, 0.05, rng),
    paint(new THREE.ConeGeometry(0.012, 0.03, 4), '#a8a8a0', { position: [0, 0.02, 0.085], rotation: [Math.PI / 2, 0, 0] }, 0.02, rng),
    paint(new THREE.BoxGeometry(0.16, 0.006, 0.05), '#6a5034', { position: [0, 0.015, 0] }, 0.08, rng),
    paint(new THREE.BoxGeometry(0.03, 0.006, 0.06), '#5a4028', { position: [0, 0.005, -0.07] }, 0.08, rng),
  ]);
}

function lotusGeometry(): THREE.BufferGeometry {
  const rng = createRng(1714);
  const parts: Parts = [];
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const r = 0.6 + rng() * 1.05;
    const s = 0.14 + rng() * 0.12;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    parts.push(paint(new THREE.CylinderGeometry(s, s, 0.012, 9, 1, false, 0.3, Math.PI * 2 - 0.6), rng() < 0.5 ? '#4f8a3a' : '#5f9a44', { position: [x, 0, z], rotation: [0, rng() * Math.PI * 2, 0] }, 0.08, rng));
    if (i % 4 === 0) {
      for (let k = 0; k < 5; k++) parts.push(paint(new THREE.ConeGeometry(0.035, 0.1, 3), k % 2 ? '#f0a8c0' : '#e88aa8', { position: [x + 0.03, 0.05, z + 0.02], rotation: [0.5 * Math.cos((k / 5) * Math.PI * 2), 0, 0.5 * Math.sin((k / 5) * Math.PI * 2)] }, 0.05, rng));
      parts.push(paint(new THREE.SphereGeometry(0.02, 5, 3), '#f2d24a', { position: [x + 0.03, 0.07, z + 0.02] }, 0.03, rng));
    }
  }
  return mergeParts(parts);
}

/** A texture of soft stripes that runs along a flowing stream (its v), for water in motion. */
function flowTexture(): THREE.DataTexture {
  const w = 4;
  const h = 32;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const s = 0.5 + 0.5 * Math.sin((y / h) * Math.PI * 4);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = 110 + s * 80;
      data[i + 1] = 160 + s * 60;
      data[i + 2] = 180 + s * 55;
      data[i + 3] = 165 + s * 80;
    }
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** A flat strip of flowing water from a to b (width w), its texture running from a to b. */
function strip(a: THREE.Vector3, b: THREE.Vector3, w: number, vertical = false): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.PlaneGeometry(w, len);
  // Plane along +y; turn it to lie from a to b.
  const dir = b.clone().sub(a).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
  if (!vertical) {
    // Face up: rotate about the strip's own axis so its normal points as near +y as it can.
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const want = new THREE.Vector3(0, 1, 0).sub(dir.clone().multiplyScalar(dir.y)).normalize();
    const angle = Math.atan2(n.clone().cross(want).dot(dir), n.dot(want));
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(dir, angle));
  } else {
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const want = new THREE.Vector3(0, 0, 1);
    const angle = Math.atan2(n.clone().cross(want).dot(dir), n.dot(want));
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(dir, angle));
  }
  g.applyQuaternion(q);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  // The texture runs downstream.
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (1 - uv.getY(i)) * len * 3);
  return g;
}

/** Water through the notches and down the step and the chute. */
function flowGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const n of NOTCHES) {
    const y = n.level + SHOULDER_TOP + 0.012;
    if (n.drop === 0) {
      // Across the dike, at the paddies' water level.
      const half = n.axis === 'x' ? 0.34 : 0.2;
      const a = n.axis === 'x' ? new THREE.Vector3(n.x + half, y, n.z) : new THREE.Vector3(n.x, y, n.z - half);
      const b = n.axis === 'x' ? new THREE.Vector3(n.x - half, y, n.z) : new THREE.Vector3(n.x, y, n.z + half);
      // Upper terrace flows west, lower east.
      parts.push(n.level === SAWAH.upper ? strip(a, b, NOTCH_W - 0.04) : strip(b, a, NOTCH_W - 0.04));
    } else {
      // Over the top of the step, then down its stone face.
      const top = new THREE.Vector3(n.x, y, n.z - 0.32);
      const lip = new THREE.Vector3(n.x, y, n.z + 0.06);
      const foot = new THREE.Vector3(n.x, SAWAH.lower + SHOULDER_TOP + 0.01, n.z + 0.14);
      parts.push(strip(top, lip, NOTCH_W - 0.04), strip(lip, foot, NOTCH_W - 0.06, true), strip(foot, new THREE.Vector3(n.x, foot.y, n.z + 0.38), NOTCH_W - 0.02));
    }
  }
  // Out of the lower terrace, into the chute and down it.
  const ly = SAWAH.lower + SHOULDER_TOP + 0.012;
  const d0 = new THREE.Vector3(DRAIN.x, ly, DRAIN.z - 0.3);
  const d1 = new THREE.Vector3(DRAIN.x, ly, DRAIN.z + 0.2);
  const end = new THREE.Vector3(CHUTE_END.x, EMBUNG_LEVEL.rainy + 0.075, CHUTE_END.z);
  // (On top of the split bamboo's floor, between its rails.)
  parts.push(strip(d0, d1, NOTCH_W - 0.04), strip(new THREE.Vector3(DRAIN.x, SAWAH.lower + SHOULDER_TOP + 0.03, DRAIN.z + 0.2), end.clone().add(new THREE.Vector3(0, 0.02, 0)), 0.09));
  const merged = mergeGeometries(parts.map((p) => p.toNonIndexed()), false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Could not merge the sawah’s water');
  return merged;
}

export interface FlockView {
  x: number;
  z: number;
  phase: 'landing' | 'feeding' | 'leaving';
  /** Seconds into the phase. */
  t: number;
}

export interface SawahFrame {
  time: number;
  dt: number;
  ducks: number;
  /** Paddies under water now (centre and water surface). */
  flooded: ReadonlyArray<{ x: number; z: number; y: number }>;
  /** Water runs through the notches: in the rainy season, or while the pump runs. */
  flowing: boolean;
  /** The pump is running. */
  pumping: boolean;
  /** The embung's water surface now. */
  waterLevel: number;
  flock: FlockView | null;
  farmer: Point2;
  /** Daylight, and no rain: egrets out in the paddies. */
  egretsOut: boolean;
}

const BIRDS = 8;
const EGRETS = 3;

export class Sawah {
  readonly group = new THREE.Group();
  /** The pump and the tali kaleng's post, for tapping (their prompts are in the game). */
  readonly pumpMesh: THREE.Mesh;
  readonly ropePostMesh: THREE.Mesh;
  private readonly ducks: THREE.Mesh[] = [];
  private readonly flywheel: THREE.Mesh;
  private readonly flow: THREE.Mesh;
  private readonly flowTex: THREE.DataTexture;
  private readonly pumpStream: THREE.Mesh;
  private readonly ropes: THREE.Mesh;
  private readonly scarecrow: THREE.Mesh;
  private readonly lotus: THREE.Mesh;
  private readonly egrets: THREE.InstancedMesh;
  private readonly birds: THREE.InstancedMesh;
  private readonly pumpBase: number;
  private shake = 0;
  private readonly egretState = Array.from({ length: EGRETS }, (_, i) => ({ paddy: i, from: null as THREE.Vector3 | null, t: 0, phase: i * 2.1, scared: 0 }));
  private readonly egretPos = Array.from({ length: EGRETS }, () => new THREE.Vector3());
  private readonly dummy = new THREE.Object3D();

  constructor(cache: AssetCache) {
    this.group.name = 'sawah';
    const terraces = new THREE.Mesh(cache.geometry('sawah:terraces', terracesGeometry), cache.lowPoly);
    terraces.receiveShadow = true;
    const props = new THREE.Mesh(cache.geometry('sawah:props', propsGeometry), cache.lowPoly);
    props.castShadow = true;
    props.receiveShadow = true;

    this.pumpBase = pumpBaseHeight();
    const yaw = pumpYaw();
    this.pumpMesh = new THREE.Mesh(cache.geometry('sawah:pump', () => pumpGeometry(this.pumpBase)), cache.lowPoly);
    this.pumpMesh.position.set(PUMP.x, 0, PUMP.z);
    this.pumpMesh.rotation.y = yaw;
    this.pumpMesh.castShadow = true;
    this.flywheel = new THREE.Mesh(cache.geometry('sawah:flywheel', flywheelGeometry), cache.lowPoly);
    this.flywheel.position.set(-0.25, this.pumpBase + 0.14, 0.0);
    this.pumpMesh.add(this.flywheel);

    this.ropePostMesh = new THREE.Mesh(
      cache.geometry('sawah:rope-handle', () => new THREE.BoxGeometry(0.62, 1.4, 0.3)),
      cache.material('sawah:invisible', () => new THREE.MeshBasicMaterial({ visible: false })),
    );
    this.ropePostMesh.position.set(ROPE_POST.x, terrainHeight(ROPE_POST.x, ROPE_POST.z) + 0.7, ROPE_POST.z);

    this.ropes = new THREE.Mesh(cache.geometry('sawah:ropes', ropesGeometry), cache.lowPoly);
    this.ropes.castShadow = false;
    this.scarecrow = new THREE.Mesh(cache.geometry('sawah:scarecrow', scarecrowGeometry), cache.lowPoly);
    this.scarecrow.position.set(SCARECROW.x, 0, SCARECROW.z);
    this.scarecrow.castShadow = true;

    this.flowTex = flowTexture();
    const flowMat = cache.material('sawah:flow', () => new THREE.MeshStandardMaterial({ color: '#ffffff', map: this.flowTex, transparent: true, opacity: 0.85, roughness: 0.15, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
    this.flow = new THREE.Mesh(cache.geometry('sawah:flow', flowGeometry), flowMat);
    this.flow.renderOrder = 2;
    this.flow.visible = false;
    // The water out of the hose while the pump runs.
    const fall = 0.24;
    this.pumpStream = new THREE.Mesh(cache.geometry('sawah:pump-stream', () => strip(OUTLET.clone().add(new THREE.Vector3(0.14, -0.02, 0)), OUTLET.clone().add(new THREE.Vector3(0.32, -fall, 0)), 0.07, true)), flowMat);
    this.pumpStream.visible = false;
    this.pumpStream.renderOrder = 2;

    this.lotus = new THREE.Mesh(cache.geometry('sawah:lotus', lotusGeometry), cache.lowPoly);
    this.lotus.position.set(POND.x, EMBUNG_LEVEL.rainy, POND.z);
    this.egrets = new THREE.InstancedMesh(cache.geometry('sawah:egret', egretGeometry), cache.lowPoly, EGRETS);
    this.egrets.castShadow = true;
    this.egrets.count = 0;
    this.birds = new THREE.InstancedMesh(cache.geometry('sawah:bird', birdGeometry), cache.lowPoly, BIRDS);
    this.birds.count = 0;
    this.birds.frustumCulled = false;
    this.egrets.frustumCulled = false;

    this.group.add(terraces, props, this.pumpMesh, this.ropePostMesh, this.ropes, this.scarecrow, this.flow, this.pumpStream, this.lotus, this.egrets, this.birds);
    const duckGeo = cache.geometry('animal:duck', () => animalGeometry('duck'));
    for (let i = 0; i < 3; i++) {
      const duck = new THREE.Mesh(duckGeo, cache.lowPoly);
      duck.castShadow = true;
      duck.visible = false;
      this.ducks.push(duck);
      this.group.add(duck);
    }
  }

  /** Every point the new scenery stands on (v1.7), for checking it keeps to ground nothing can be built on. */
  static footprint(): Point2[] {
    const pts: Point2[] = [];
    const add = (x: number, z: number, r = 0): void => {
      pts.push({ x, z });
      if (r > 0) for (let k = 0; k < 8; k++) pts.push({ x: x + Math.cos((k / 8) * Math.PI * 2) * r, z: z + Math.sin((k / 8) * Math.PI * 2) * r });
    };
    add(PUMP.x, PUMP.z, 0.45);
    add(ROPE_POST.x, ROPE_POST.z, 0.35);
    add(SAUNG.x, SAUNG.z, 0.85 * Math.SQRT2);
    add(SCARECROW.x, SCARECROW.z, 0.55);
    for (const p of POLES) add(p.x, p.z, 0.05);
    for (let t = 0; t <= 1.0001; t += 0.1) add(THREE.MathUtils.lerp(DRAIN.x, CHUTE_END.x, t), THREE.MathUtils.lerp(DRAIN.z, CHUTE_END.z, t), 0.1);
    // The suction hose (into the embung) and the delivery hose, along every stretch.
    const dir = new THREE.Vector2(POND.x - PUMP.x, POND.z - PUMP.z).normalize();
    for (let t = 0; t <= 1.0001; t += 0.1) add(THREE.MathUtils.lerp(PUMP.x, POND.x - dir.x * 1.5, t), THREE.MathUtils.lerp(PUMP.z, POND.z - dir.y * 1.5, t), 0.05);
    const hose = hosePath();
    for (let i = 1; i < hose.length; i++) for (let t = 0; t <= 1.0001; t += 0.1) add(THREE.MathUtils.lerp(hose[i - 1]!.x, hose[i]!.x, t), THREE.MathUtils.lerp(hose[i - 1]!.z, hose[i]!.z, t), 0.05);
    return pts;
  }

  /** The farmer pulled the tali kaleng: the ropes shake and the cans rattle. */
  pullRope(): void {
    this.shake = 1.6;
  }

  update(f: SawahFrame): void {
    const { time, dt } = f;
    // Ducks paddle in the flooded paddies (up to three), each circling in its own, bobbing.
    const shown = f.flooded.length === 0 ? 0 : Math.min(this.ducks.length, f.ducks);
    this.ducks.forEach((duck, i) => {
      duck.visible = i < shown;
      if (!duck.visible) return;
      const paddy = f.flooded[(i * 2) % f.flooded.length]!;
      const a = time * (0.35 + i * 0.07) + i * 2.1;
      const r = 0.5 + 0.08 * Math.sin(time * 0.6 + i);
      duck.position.set(paddy.x + Math.cos(a) * r, paddy.y - 0.09 + Math.sin(time * 2.6 + i) * 0.012, paddy.z + Math.sin(a) * r);
      duck.rotation.y = -a;
    });
    // Water through the notches, down the step and the chute; out of the hose while pumping.
    this.flow.visible = f.flowing;
    this.pumpStream.visible = f.pumping;
    // (The stripes' texture coordinate falls downstream, so a growing offset moves them along.)
    if (f.flowing || f.pumping) this.flowTex.offset.y = (this.flowTex.offset.y + dt * 1.6) % 1000;
    // The pump shakes a little and its flywheel turns while it runs.
    if (f.pumping) {
      this.flywheel.rotation.x += dt * 26;
      this.pumpMesh.position.set(PUMP.x + Math.sin(time * 61) * 0.004, Math.sin(time * 47) * 0.005, PUMP.z);
    } else this.pumpMesh.position.set(PUMP.x, 0, PUMP.z);
    // The ropes shake after a pull, dying away.
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const amp = Math.min(1, this.shake / 1.2) * 0.035;
      this.ropes.position.set(Math.sin(time * 37) * amp * 0.6, Math.sin(time * 29) * amp, Math.cos(time * 33) * amp * 0.6);
    } else this.ropes.position.set(0, 0, 0);
    this.scarecrow.rotation.z = Math.sin(time * 1.1) * 0.025;
    this.scarecrow.rotation.x = Math.sin(time * 0.8 + 1) * 0.015;
    this.lotus.position.y = f.waterLevel + 0.008;
    this.updateEgrets(f);
    this.updateFlock(f);
  }

  private updateEgrets(f: SawahFrame): void {
    const n = f.flooded.length;
    if (!f.egretsOut || n === 0) {
      this.egrets.count = 0;
      return;
    }
    const count = Math.min(EGRETS, n);
    for (let i = 0; i < count; i++) {
      const e = this.egretState[i]!;
      if (e.paddy >= n) e.paddy = (i * 2) % n;
      const home = f.flooded[e.paddy]!;
      // Wandering slowly in their paddy, stopping to fish.
      const w = f.time * 0.13 + e.phase;
      const target = new THREE.Vector3(home.x + Math.sin(w) * 0.55, home.y - 0.02, home.z + Math.sin(w * 1.7) * 0.45);
      // The farmer comes near: off to the paddy farthest from them.
      if (e.from === null && Math.hypot(this.egretPos[i]!.x - f.farmer.x, this.egretPos[i]!.z - f.farmer.z) < 2.4 && this.egretPos[i]!.lengthSq() > 0) {
        let far = e.paddy;
        let best = -1;
        f.flooded.forEach((p, k) => {
          const d = Math.hypot(p.x - f.farmer.x, p.z - f.farmer.z);
          if (d > best) {
            best = d;
            far = k;
          }
        });
        if (far !== e.paddy) {
          e.from = this.egretPos[i]!.clone();
          e.paddy = far;
          e.t = 0;
        }
      }
      const pos = this.egretPos[i]!;
      let yaw = Math.atan2(Math.cos(w) * 0.55, Math.cos(w * 1.7) * 1.7 * 0.45);
      let lift = 0;
      if (e.from) {
        e.t += f.dt / 1.6;
        const t = Math.min(1, e.t);
        pos.lerpVectors(e.from, target, t);
        lift = Math.sin(t * Math.PI) * 1.4;
        yaw = Math.atan2(target.x - e.from.x, target.z - e.from.z);
        if (t >= 1) e.from = null;
      } else pos.copy(target);
      const peck = Math.max(0, Math.sin(f.time * 0.9 + e.phase * 3)) ** 8 * 0.5;
      this.dummy.position.set(pos.x, pos.y + lift, pos.z);
      this.dummy.rotation.set(peck, yaw, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.egrets.setMatrixAt(i, this.dummy.matrix);
    }
    this.egrets.count = count;
    this.egrets.instanceMatrix.needsUpdate = true;
  }

  private updateFlock(f: SawahFrame): void {
    const fl = f.flock;
    if (!fl) {
      this.birds.count = 0;
      return;
    }
    const top = (fl.z < SAWAH.splitZ ? SAWAH.upper : SAWAH.lower) + 0.86;
    for (let i = 0; i < BIRDS; i++) {
      // Each bird's own spot on the rice, and the way it came in and goes off.
      const a = i * 2.39996;
      const r = 0.22 + ((i * 37) % 10) / 14;
      const spot = new THREE.Vector3(fl.x + Math.cos(a) * r, top, fl.z + Math.sin(a) * r * 0.9);
      const away = new THREE.Vector3(Math.cos(a * 0.5 + 1.2), 0, Math.sin(a * 0.5 + 1.2));
      const sky = new THREE.Vector3(fl.x - 7 + i * 0.3, top + 5, fl.z - 6);
      let p: THREE.Vector3;
      let flying = false;
      let yaw = a;
      if (fl.phase === 'landing') {
        const t = Math.min(1, fl.t / 1.6 + i * 0.02);
        p = sky.clone().lerp(spot, 1 - (1 - t) * (1 - t));
        flying = t < 0.98;
        yaw = Math.atan2(spot.x - sky.x, spot.z - sky.z);
      } else if (fl.phase === 'feeding') {
        // Hopping about on the ears of rice, turning now and then.
        const hop = Math.abs(Math.sin(f.time * 6 + i * 1.7));
        const step = Math.floor((f.time + i * 0.7) / 1.3);
        p = spot.clone().add(new THREE.Vector3(Math.sin(step * 2.1 + i) * 0.1, hop ** 6 * 0.06, Math.cos(step * 1.7 + i) * 0.1));
        yaw = step * 1.3 + i;
      } else {
        const t = Math.min(1, fl.t / 2.2 + i * 0.015);
        p = spot.clone().add(away.clone().multiplyScalar(t * t * 9)).add(new THREE.Vector3(0, t * 5, 0));
        flying = true;
        yaw = Math.atan2(away.x, away.z);
      }
      this.dummy.position.copy(p);
      this.dummy.rotation.set(flying ? -0.2 : 0.1, yaw, 0);
      // Wings beating (a quick squash across) while flying.
      const flap = flying ? 0.45 + 0.55 * Math.abs(Math.sin(f.time * 38 + i)) : 0.5;
      // (A little larger than life, so they read from the farmer's camera.)
      this.dummy.scale.set(flap * 1.35, 1.35, 1.35);
      this.dummy.updateMatrix();
      this.birds.setMatrixAt(i, this.dummy.matrix);
    }
    this.birds.count = BIRDS;
    this.birds.instanceMatrix.needsUpdate = true;
  }
}
