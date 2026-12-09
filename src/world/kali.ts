import { POND } from './layout';

/**
 * The kali (v1.9): where the embung's water comes from and where it goes. A spring at the foot
 * of the east hills feeds a little stream that winds west along the meadow's natural low into
 * the embung; in the rainy season the full embung spills over its south rim into a second
 * stream, which runs south under a wooden footbridge and leaves the basin through a gorge in
 * the southern hills. In the dry season the spring still runs, but the embung no longer
 * overflows and the southern stream's bed lies dry.
 *
 * This module is plain geometry and numbers (no Three.js): the two streams as smooth curves
 * sampled every half metre, their water levels (always falling downstream), the channel cut
 * into the ground (terrain.ts), the crossings, and what may stand near the water. The streams
 * are drawn in kaliView.ts.
 */

export type KaliId = 'spring' | 'spill';

export interface KaliSample {
  x: number;
  z: number;
  /** Distance downstream from the source, metres. */
  s: number;
  /** Downstream direction (unit). */
  dx: number;
  dz: number;
}

/** Control points, upstream first. The curve passes through each. */
const CONTROL: Readonly<Record<KaliId, ReadonlyArray<readonly [number, number]>>> = {
  // From the spring at the hill foot (outside the walkable basin) down the meadow's low to the
  // embung's east-south-east shore, clear of the saung and the chest by the pond.
  spring: [
    [55, 14.8],
    [50, 15.0],
    [44, 15.6],
    [37, 16.4],
    [31, 16.8],
    [26.5, 18.0],
    [22.6, 19.5],
  ],
  // From the embung's south rim, south past the farm and out through the hills.
  spill: [
    [19.6, 21.0],
    [19.0, 24.5],
    [18.0, 28.5],
    [18.2, 31.5],
    [19.4, 35.5],
    [18.6, 40.5],
    [17.0, 46],
    [17.6, 52],
    [18.8, 58],
    [18.0, 66],
    [19.0, 76],
    [18.5, 88],
    [19.0, 100],
  ],
};

/** Half the water's width: the spring stream widens on its way; the spill stream is wider. */
export function waterHalfWidth(id: KaliId, s: number, length: number): number {
  return id === 'spring' ? 0.85 + 0.2 * Math.min(1, s / length) : 1.2;
}

/** Bank: from the water's edge the ground rises to just above the water over this width. */
export const BANK = 0.45;
/** How far below the water the bed lies. */
export const BED_DEPTH = 0.4;
/** How far above the water the bank's top stands (low ground is raised to it, as a little levee). */
export const BANK_TOP = 0.2;
/** Slope of the valley sides where the stream cuts through higher ground (rise per metre). */
export const VALLEY_SLOPE = 0.75;
/** The spring stream enters the embung a hair above its rainy-season level, so it always flows in. */
export const MOUTH_LEVEL = -0.58;
/** The spill leaves the embung just below its rainy-season level (−0.62). */
export const OUTLET_LEVEL = -0.7;

function catmullRom(points: ReadonlyArray<readonly [number, number]>, step: number): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  const p = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]!;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = p(i - 1);
    const p1 = p(i);
    const p2 = p(i + 1);
    const p3 = p(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.ceil(len / (step / 2)));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0[0], p1[0], p2[0], p3[0]), z: f(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  const last = points[points.length - 1]!;
  out.push({ x: last[0], z: last[1] });
  return out;
}

/** The curve resampled every `step` metres along its length. */
function resample(points: Array<{ x: number; z: number }>, step: number): KaliSample[] {
  const out: KaliSample[] = [];
  let carry = 0;
  let s = 0;
  out.push({ x: points[0]!.x, z: points[0]!.z, s: 0, dx: 0, dz: 0 });
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    let t = step - carry;
    while (t <= len) {
      s += step;
      out.push({ x: a.x + ((b.x - a.x) * t) / len, z: a.z + ((b.z - a.z) * t) / len, s, dx: 0, dz: 0 });
      t += step;
    }
    carry = len - (t - step);
  }
  const end = points[points.length - 1]!;
  const prev = out[out.length - 1]!;
  const tail = Math.hypot(end.x - prev.x, end.z - prev.z);
  if (tail > 0.05) out.push({ x: end.x, z: end.z, s: prev.s + tail, dx: 0, dz: 0 });
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - 1)]!;
    const b = out[Math.min(out.length - 1, i + 1)]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    out[i]!.dx = (b.x - a.x) / len;
    out[i]!.dz = (b.z - a.z) / len;
  }
  return out;
}

export const SAMPLE_STEP = 0.5;

export const KALI: Readonly<Record<KaliId, readonly KaliSample[]>> = {
  spring: resample(catmullRom(CONTROL.spring, SAMPLE_STEP), SAMPLE_STEP),
  spill: resample(catmullRom(CONTROL.spill, SAMPLE_STEP), SAMPLE_STEP),
};

export const KALI_IDS: readonly KaliId[] = ['spring', 'spill'];

export function kaliLength(id: KaliId): number {
  const list = KALI[id];
  return list[list.length - 1]!.s;
}

// ---------------------------------------------------------------- water levels

type Height = (x: number, z: number) => number;

interface Levels {
  /** Water surface at each sample. */
  level: Float64Array;
  /** How far from the centre line the cut reaches at each sample (valley sides included). */
  reach: Float64Array;
}

let levels: Record<KaliId, Levels> | null = null;

/**
 * Water levels from the natural ground (worked out once): each sample's water stands a little
 * below the lowest ground across the stream there, and never higher than upstream, so the water
 * only ever runs downhill. The spring stream never sinks below the embung's rainy-season level
 * (low ground there gets banks instead); the spill starts just below it.
 */
function computeLevels(natural: Height): Record<KaliId, Levels> {
  const out = {} as Record<KaliId, Levels>;
  for (const id of KALI_IDS) {
    const list = KALI[id];
    const length = kaliLength(id);
    const level = new Float64Array(list.length);
    const reach = new Float64Array(list.length);
    let prev = Infinity;
    for (let i = 0; i < list.length; i++) {
      const p = list[i]!;
      const w = waterHalfWidth(id, p.s, length) + 0.5;
      let low = Infinity;
      let high = -Infinity;
      for (const k of [-1, -0.5, 0, 0.5, 1]) {
        const h = natural(p.x - p.dz * w * k, p.z + p.dx * w * k);
        low = Math.min(low, h);
        high = Math.max(high, h);
      }
      let l: number;
      if (i === 0) l = id === 'spring' ? low - 0.35 : OUTLET_LEVEL;
      else l = Math.min(prev - (id === 'spring' ? 0.002 : 0.004) * (p.s - list[i - 1]!.s), low - 0.25);
      if (id === 'spring') l = Math.max(l, MOUTH_LEVEL);
      if (i > 0) l = Math.min(l, prev);
      level[i] = l;
      prev = l;
      // The valley sides reach out until they meet the natural ground (with some to spare).
      let top = high;
      for (const k of [-6, -3, 3, 6]) top = Math.max(top, natural(p.x - p.dz * k, p.z + p.dx * k));
      reach[i] = waterHalfWidth(id, p.s, length) + BANK + Math.max(1.6, (top - (l + BANK_TOP)) / VALLEY_SLOPE + 1.2);
    }
    out[id] = { level, reach };
  }
  return out;
}

function levelsFor(natural: Height): Record<KaliId, Levels> {
  levels ??= computeLevels(natural);
  return levels;
}

/** Chunks of samples with their bounds, for a quick "nowhere near" answer. */
interface Chunk {
  id: KaliId;
  from: number;
  to: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

let chunks: Chunk[] | null = null;

function chunksFor(natural: Height): Chunk[] {
  if (chunks) return chunks;
  const lv = levelsFor(natural);
  const out: Chunk[] = [];
  for (const id of KALI_IDS) {
    const list = KALI[id];
    for (let from = 0; from < list.length - 1; from += 12) {
      const to = Math.min(list.length - 1, from + 12);
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (let i = from; i <= to; i++) {
        const r = lv[id].reach[i]!;
        minX = Math.min(minX, list[i]!.x - r);
        maxX = Math.max(maxX, list[i]!.x + r);
        minZ = Math.min(minZ, list[i]!.z - r);
        maxZ = Math.max(maxZ, list[i]!.z + r);
      }
      out.push({ id, from, to, minX, maxX, minZ, maxZ });
    }
  }
  chunks = out;
  return out;
}

export interface KaliNear {
  id: KaliId;
  /** Distance from the centre line. */
  d: number;
  /** Distance downstream of the nearest point, and the water level there. */
  s: number;
  level: number;
  /** Half the water's width there. */
  w: number;
  /** Which side of the stream (+1 left looking downstream, −1 right). */
  side: number;
  reach: number;
}

/** The nearest point of either stream, if (x, z) is within its cut (`extra` metres more). */
export function nearKali(x: number, z: number, natural: Height, extra = 0): KaliNear | null {
  const lv = levelsFor(natural);
  let best: KaliNear | null = null;
  for (const c of chunksFor(natural)) {
    if (x < c.minX - extra || x > c.maxX + extra || z < c.minZ - extra || z > c.maxZ + extra) continue;
    const list = KALI[c.id];
    for (let i = c.from; i < c.to; i++) {
      const a = list[i]!;
      const b = list[i + 1]!;
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const len2 = vx * vx + vz * vz;
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / len2)) : 0;
      const px = a.x + vx * t;
      const pz = a.z + vz * t;
      const d = Math.hypot(x - px, z - pz);
      if (best && d >= best.d) continue;
      const level = lv[c.id].level[i]! + (lv[c.id].level[i + 1]! - lv[c.id].level[i]!) * t;
      const reach = lv[c.id].reach[i]! + (lv[c.id].reach[i + 1]! - lv[c.id].reach[i]!) * t;
      const s = a.s + (b.s - a.s) * t;
      if (d > reach + extra) continue;
      const cross = vx * (z - a.z) - vz * (x - a.x);
      best = { id: c.id, d, s, level, w: waterHalfWidth(c.id, s, kaliLength(c.id)), side: cross >= 0 ? 1 : -1, reach };
    }
  }
  return best;
}

function smooth(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

/** Near the embung the embung's own shore wins: the streams only cut their channel there. */
function byThePond(x: number, z: number): boolean {
  return Math.hypot(x - POND.x, z - POND.z) < POND.radius + 0.9;
}

/**
 * The ground with the streams cut into it: a bed below the water, banks rising to just above
 * it (low ground is raised into little levees), and valley sides where the stream cuts through
 * higher ground. `h` is the natural ground at (x, z).
 */
export function carveKali(x: number, z: number, h: number, natural: Height): number {
  const k = nearKali(x, z, natural);
  if (!k) return h;
  const w0 = k.w - 0.15;
  const w1 = k.w + BANK;
  const bed = k.level - BED_DEPTH;
  const bankTop = k.level + BANK_TOP;
  // By the embung only the water's own channel is cut; its shore stays as it was.
  if (byThePond(x, z)) return k.d < k.w + 0.1 ? Math.min(h, bed + (bankTop - bed) * smooth((k.d - w0) / (k.w + 0.1 - w0))) : h;
  if (k.d <= w0) return bed;
  if (k.d <= w1) return bed + (bankTop - bed) * smooth((k.d - w0) / (w1 - w0));
  if (h > bankTop) return Math.min(h, bankTop + (k.d - w1) * VALLEY_SLOPE);
  return Math.max(h, bankTop - (k.d - w1) * 0.5);
}

/** Water level of a stream at a distance downstream (for drawing and tests). */
export function levelAt(id: KaliId, s: number, natural: Height): number {
  const lv = levelsFor(natural)[id].level;
  const i = Math.max(0, Math.min(lv.length - 1, Math.round(s / SAMPLE_STEP)));
  return lv[i]!;
}

export function reachAt(id: KaliId, i: number, natural: Height): number {
  return levelsFor(natural)[id].reach[i]!;
}

// ---------------------------------------------------------------- crossings

export interface KaliCrossing {
  kind: 'stones' | 'bridge';
  id: KaliId;
  /** Index of the sample it crosses at. */
  i: number;
  x: number;
  z: number;
  /** Downstream direction there (unit); the crossing runs across it. */
  dx: number;
  dz: number;
  /** Half its length across the stream, and half its width along it. */
  halfLength: number;
  halfWidth: number;
}

function crossingAt(kind: KaliCrossing['kind'], id: KaliId, near: { x: number; z: number }, halfWidth: number): KaliCrossing {
  const list = KALI[id];
  let i = 0;
  let best = Infinity;
  list.forEach((p, j) => {
    const d = Math.hypot(p.x - near.x, p.z - near.z);
    if (d < best) {
      best = d;
      i = j;
    }
  });
  const p = list[i]!;
  const w = waterHalfWidth(id, p.s, kaliLength(id));
  return { kind, id, i, x: p.x, z: p.z, dx: p.dx, dz: p.dz, halfLength: w + BANK + (kind === 'bridge' ? 0.9 : 0.35), halfWidth };
}

/** Stepping stones over the spring stream, and a footbridge over the spill. */
export const CROSSINGS: readonly KaliCrossing[] = [crossingAt('stones', 'spring', { x: 34, z: 16.6 }, 0.7), crossingAt('bridge', 'spill', { x: 18.1, z: 30 }, 0.75)];

/**
 * Ground the kali keeps for itself, as circles along each stream (the water, its banks and, in
 * the gorge, the valley sides) and at both ends of each crossing (`approach`). For scenery and
 * for what the player may build.
 */
export function kaliKeepOut(natural: Height): { band: Array<{ x: number; z: number; water: number; bank: number; reach: number }>; approach: Array<{ x: number; z: number }> } {
  const band: Array<{ x: number; z: number; water: number; bank: number; reach: number }> = [];
  for (const id of KALI_IDS) {
    const list = KALI[id];
    for (let i = 0; i < list.length; i += 2) {
      const p = list[i]!;
      const w = waterHalfWidth(id, p.s, kaliLength(id));
      band.push({ x: p.x, z: p.z, water: w, bank: w + BANK, reach: reachAt(id, i, natural) });
    }
  }
  const approach = CROSSINGS.flatMap((c) => crossingEnds(c, 1.0));
  return { band, approach };
}

/** Where (x, z) lies on a crossing: across from its middle (−1 … 1 bank to bank), and along. */
export function onCrossing(c: KaliCrossing, x: number, z: number): { u: number; v: number } | null {
  const rx = x - c.x;
  const rz = z - c.z;
  const along = rx * c.dx + rz * c.dz;
  const across = rx * -c.dz + rz * c.dx;
  if (Math.abs(along) > c.halfWidth || Math.abs(across) > c.halfLength) return null;
  return { u: across / c.halfLength, v: along / c.halfWidth };
}

/** The ends of a crossing (on either bank), in the world. */
export function crossingEnds(c: KaliCrossing, extra = 0): [{ x: number; z: number }, { x: number; z: number }] {
  const l = c.halfLength + extra;
  return [
    { x: c.x + c.dz * l, z: c.z - c.dx * l },
    { x: c.x - c.dz * l, z: c.z + c.dx * l },
  ];
}

/**
 * Where someone found standing in a stream stands instead (v1.9): an older save may have left
 * the farmer where the kali now runs. The nearer bank, `clear` metres beyond the water's edge;
 * null when (x, z) is dry, or on a crossing. Pure, for tests.
 */
export function outOfKali(x: number, z: number, natural: Height, clear: number): { x: number; z: number } | null {
  let px = x;
  let pz = z;
  let moved = false;
  // Twice at most: where the two streams meet the embung, a step off one could land in the other.
  for (let round = 0; round < 2; round++) {
    const k = nearKali(px, pz, natural);
    if (!k || k.d >= k.w + clear) break;
    if (CROSSINGS.some((c) => onCrossing(c, px, pz) !== null)) break;
    const list = KALI[k.id];
    const p = list[Math.max(0, Math.min(list.length - 1, Math.round(k.s / SAMPLE_STEP)))]!;
    // The centre line there, then out along the normal to the side the farmer was on.
    const cx = px - -p.dz * k.side * k.d;
    const cz = pz - p.dx * k.side * k.d;
    px = cx + -p.dz * k.side * (k.w + clear);
    pz = cz + p.dx * k.side * (k.w + clear);
    moved = true;
  }
  return moved ? { x: px, z: pz } : null;
}
