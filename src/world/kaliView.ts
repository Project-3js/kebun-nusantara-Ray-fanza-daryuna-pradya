import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flowStrip, riverTexture } from '../rendering/water';
import type { Collider } from './colliders';
import { BANK, CROSSINGS, KALI, KALI_IDS, MOUTH_LEVEL, SAMPLE_STEP, crossingEnds, kaliLength, levelAt, onCrossing, waterHalfWidth, type KaliCrossing, type KaliId } from './kali';
import { EMBUNG_LEVEL } from './sawah';
import { KALI_MESH_DROP, groundColour, naturalHeight, terrainHeight } from './terrain';
import { POND } from './layout';

/**
 * The kali drawn (v1.9): each stream's water as a ribbon with streaks sliding downstream, its
 * banks drawn over the terrain (whose coarse triangles are kept below the water, terrain.ts),
 * reeds and stones along them, the spring's rocks, the stepping stones and the footbridge. Also
 * what keeps the farmer out of the water, and the crossings' walking surfaces.
 */

const STONE = '#8f8a7e';
const WOOD = '#8a5a34';
const WOOD_DARK = '#5e3b22';
const MUD = new THREE.Color('#7d6c48');

/** Only what lies inside the walkable basin needs colliders (a little past its edge). */
const WALK_RADIUS = 55;

export interface KaliSet {
  group: THREE.Group;
  /** Keep the farmer and villagers out of the water, except over the crossings. */
  colliders: Collider[];
  /** The walking surface over a crossing (stones, bridge deck), or null. */
  floorAt(x: number, z: number): number | null;
  /** In the dry season the embung does not overflow: the southern stream's bed lies dry. */
  setSeason(season: 'rainy' | 'dry'): void;
  update(dt: number): void;
}

function sideways(i: number, list: (typeof KALI)[KaliId]): { nx: number; nz: number } {
  const p = list[i]!;
  return { nx: -p.dz, nz: p.dx };
}

/** A stream's water: a ribbon a little wider than the channel, so its edges tuck under the banks. */
function ribbonGeometry(id: KaliId): THREE.BufferGeometry {
  const list = KALI[id];
  const length = kaliLength(id);
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  list.forEach((p, i) => {
    const { nx, nz } = sideways(i, list);
    const w = waterHalfWidth(id, p.s, length) + 0.3;
    const y = levelAt(id, p.s, naturalHeight) + 0.02;
    pos.push(p.x + nx * w, y, p.z + nz * w, p.x - nx * w, y, p.z - nz * w);
    uv.push(0, p.s * 0.35, 1, p.s * 0.35);
    if (i > 0) {
      const a = (i - 1) * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Both banks, from under the water's edge out past where the terrain mesh was lowered. */
function banksGeometry(id: KaliId): THREE.BufferGeometry {
  const list = KALI[id];
  const length = kaliLength(id);
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  const c = new THREE.Color();
  const across = [0.12, BANK, BANK + 0.5, KALI_MESH_DROP + 0.3];
  const n = across.length;
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    list.forEach((p, i) => {
      const { nx, nz } = sideways(i, list);
      const w = waterHalfWidth(id, p.s, length);
      across.forEach((o, k) => {
        const d = w + o;
        const x = p.x + nx * d * side;
        const z = p.z + nz * d * side;
        const y = terrainHeight(x, z) + 0.025;
        pos.push(x, y, z);
        groundColour(x, y, z, c);
        if (k < 2) c.lerp(MUD, k === 0 ? 0.85 : 0.5);
        col.push(c.r, c.g, c.b);
      });
    });
    // Faces up on both sides of the stream.
    for (let i = 0; i < list.length - 1; i++) {
      for (let k = 0; k < n - 1; k++) {
        const a = base + i * n + k;
        const b = a + n;
        if (side > 0) index.push(a, a + 1, b, a + 1, b + 1, b);
        else index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  g.dispose();
  flat.computeVertexNormals();
  return flat;
}

/** Rocks around the spring, at the foot of the hill, with the water welling up between them. */
function springGeometry(): THREE.BufferGeometry {
  const rng = createRng(1909);
  const list = KALI.spring;
  const p = list[0]!;
  const parts: THREE.BufferGeometry[] = [];
  const y = terrainHeight(p.x, p.z);
  const rocks: Array<[number, number, number]> = [[-1.6, -0.6, 1.1], [-1.2, 1.1, 0.9], [-2.4, 0.3, 1.3], [0.3, -1.7, 0.7], [0.4, 1.8, 0.75], [-0.8, -1.9, 0.6], [-0.6, 2.0, 0.55]];
  for (const [back, side, r] of rocks) {
    const x = p.x - p.dx * back - p.dz * side;
    const z = p.z - p.dz * back + p.dx * side;
    parts.push(paint(new THREE.DodecahedronGeometry(r, 0), rng() > 0.5 ? STONE : '#7e796c', { position: [x, terrainHeight(x, z) + r * 0.35, z], scale: [1.2, 0.8, 1] }, 0.08, rng));
  }
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2;
    const x = p.x + Math.cos(a) * (1.6 + rng());
    const z = p.z + Math.sin(a) * (1.6 + rng());
    parts.push(paint(new THREE.ConeGeometry(0.1, 0.9, 4), '#5e8f3a', { position: [x, terrainHeight(x, z) + 0.4, z] }));
  }
  void y;
  return mergeParts(parts);
}

/** Reeds and stones along the banks, never on the crossings or by the embung. */
function bankDressing(id: KaliId): THREE.BufferGeometry | null {
  const rng = createRng(id === 'spring' ? 1911 : 1912);
  const list = KALI[id];
  const length = kaliLength(id);
  const parts: THREE.BufferGeometry[] = [];
  const crossings = CROSSINGS.filter((c) => c.id === id);
  for (let i = 2; i < list.length - 1; i += 3) {
    const p = list[i]!;
    if (Math.hypot(p.x, p.z) > WALK_RADIUS + 25) break;
    if (Math.hypot(p.x - POND.x, p.z - POND.z) < POND.radius + 1.5) continue;
    if (crossings.some((c) => Math.abs(list[c.i]!.s - p.s) < c.halfWidth + 1.6)) continue;
    const roll = rng();
    const side = rng() > 0.5 ? 1 : -1;
    const w = waterHalfWidth(id, p.s, length);
    const off = w + 0.25 + rng() * 0.5;
    const x = p.x - p.dz * off * side;
    const z = p.z + p.dx * off * side;
    const y = terrainHeight(x, z);
    if (roll < 0.55) {
      const n = 3 + Math.floor(rng() * 4);
      for (let k = 0; k < n; k++) {
        const h = 0.6 + rng() * 0.6;
        const rx = x + (rng() - 0.5) * 0.4;
        const rz = z + (rng() - 0.5) * 0.4;
        parts.push(paint(new THREE.ConeGeometry(0.05, h, 3), k % 2 ? '#6f9b3e' : '#5e8f3a', { position: [rx, y + h / 2, rz], rotation: [(rng() - 0.5) * 0.3, 0, (rng() - 0.5) * 0.3] }));
        if (k === 0) parts.push(paint(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 5), '#6a4a2a', { position: [rx, y + h + 0.05, rz] }));
      }
    } else if (roll < 0.8) {
      const r = 0.18 + rng() * 0.25;
      parts.push(paint(new THREE.DodecahedronGeometry(r, 0), STONE, { position: [x, y + r * 0.3, z], scale: [1.3, 0.7, 1] }, 0.08, rng));
    }
  }
  return parts.length > 0 ? mergeParts(parts) : null;
}

/** Flat stones across the spring stream, close enough to step from one to the next. */
function stonesGeometry(c: KaliCrossing): THREE.BufferGeometry {
  const rng = createRng(1913);
  const parts: THREE.BufferGeometry[] = [];
  const level = levelAt(c.id, KALI[c.id][c.i]!.s, naturalHeight);
  for (const u of [-0.78, -0.39, 0, 0.39, 0.78]) {
    const l = u * c.halfLength;
    const x = c.x - c.dz * l;
    const z = c.z + c.dx * l;
    const top = Math.max(level + 0.1, terrainHeight(x, z) + 0.04);
    parts.push(paint(new THREE.CylinderGeometry(0.42, 0.48, 0.5, 7), rng() > 0.5 ? STONE : '#9d978a', { position: [x, top - 0.25, z], rotation: [0, rng() * Math.PI, 0], scale: [1.1, 1, 0.95] }, 0.06, rng));
  }
  return mergeParts(parts);
}

/** The deck height over a crossing at u (−1 … 1, bank to bank). */
function deckHeight(c: KaliCrossing, u: number): number {
  const [a, b] = crossingEnds(c);
  const ha = terrainHeight(a.x, a.z);
  const hb = terrainHeight(b.x, b.z);
  const t = (u + 1) / 2;
  if (c.kind === 'stones') {
    const level = levelAt(c.id, KALI[c.id][c.i]!.s, naturalHeight);
    return level + 0.1;
  }
  // Flush with the ground at both ends (no step up), arching half a metre over the water.
  return ha + (hb - ha) * t + 0.5 * Math.sin(Math.PI * t);
}

/** A wooden footbridge, gently arched, with a rail on each side. */
function bridgeGeometry(c: KaliCrossing): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Turns a part's own x axis to run across the stream, along the bridge: (−dz, dx).
  const yaw = Math.atan2(-c.dx, -c.dz);
  const planks = 14;
  for (let k = 0; k < planks; k++) {
    const u0 = -1 + (2 * k) / planks;
    const u1 = -1 + (2 * (k + 1)) / planks;
    const um = (u0 + u1) / 2;
    const l = um * c.halfLength;
    const y = (deckHeight(c, u0) + deckHeight(c, u1)) / 2 - 0.05;
    const tilt = Math.atan2(deckHeight(c, u1) - deckHeight(c, u0), (u1 - u0) * c.halfLength);
    const g = paint(new THREE.BoxGeometry((2 * c.halfLength) / planks - 0.03, 0.08, c.halfWidth * 2), k % 2 ? WOOD : '#9a6b3c');
    g.rotateZ(tilt);
    g.rotateY(yaw);
    g.translate(c.x - c.dz * l, y, c.z + c.dx * l);
    parts.push(g);
  }
  // Two beams under the deck and the rails along both sides.
  for (const side of [-1, 1]) {
    const off = side * (c.halfWidth - 0.08);
    for (let k = 0; k <= 6; k++) {
      const u = -0.92 + (1.84 * k) / 6;
      const l = u * c.halfLength;
      const x = c.x - c.dz * l + c.dx * off;
      const z = c.z + c.dx * l + c.dz * off;
      const y = deckHeight(c, u);
      parts.push(paint(new THREE.CylinderGeometry(0.045, 0.05, 0.9, 5), WOOD_DARK, { position: [x, y + 0.42, z] }));
      if (k < 6) {
        const u2 = -0.92 + (1.84 * (k + 1)) / 6;
        const l2 = u2 * c.halfLength;
        const x2 = c.x - c.dz * l2 + c.dx * off;
        const z2 = c.z + c.dx * l2 + c.dz * off;
        const y2 = deckHeight(c, u2);
        const len = Math.hypot(x2 - x, y2 - y, z2 - z);
        const rail = paint(new THREE.CylinderGeometry(0.035, 0.035, len, 5), WOOD, {});
        rail.rotateZ(Math.PI / 2);
        rail.rotateZ(Math.atan2(y2 - y, Math.hypot(x2 - x, z2 - z)));
        rail.rotateY(yaw);
        rail.translate((x + x2) / 2, (y + y2) / 2 + 0.85, (z + z2) / 2);
        parts.push(rail);
      }
    }
    for (let k = 0; k < 8; k++) {
      const u = -1 + (2 * k + 1) / 8;
      const l = u * c.halfLength;
      const x = c.x - c.dz * l + c.dx * off;
      const z = c.z + c.dx * l + c.dz * off;
      const g = paint(new THREE.BoxGeometry((2 * c.halfLength) / 8 + 0.02, 0.12, 0.1), WOOD_DARK);
      g.rotateZ(Math.atan2(deckHeight(c, u + 0.125) - deckHeight(c, u - 0.125), 0.25 * c.halfLength));
      g.rotateY(yaw);
      g.translate(x, deckHeight(c, u) - 0.16, z);
      parts.push(g);
    }
  }
  return mergeParts(parts);
}

/**
 * The water's edges as colliders (a line along each bank, inside the water), open over the
 * crossings, whose sides are closed by low guards instead. The embung's own collider closes the
 * streams' ends there.
 */
function waterColliders(): Collider[] {
  const out: Collider[] = [];
  for (const id of KALI_IDS) {
    const list = KALI[id];
    const length = kaliLength(id);
    const crossings = CROSSINGS.filter((c) => c.id === id).map((c) => ({ c, from: list[c.i]!.s - c.halfWidth - 0.02, to: list[c.i]!.s + c.halfWidth + 0.02 }));
    // A line every two metres follows the gentle bends to within a few centimetres; it stops
    // exactly at each crossing's sides, where the guards close it.
    const stops = new Set<number>();
    for (let s = 0; s < length; s += 2) stops.add(s);
    stops.add(length);
    for (const x of crossings) stops.add(x.from).add(x.to);
    const at = [...stops].sort((a, b) => a - b);
    const point = (s: number) => {
      const f = Math.max(0, Math.min(list.length - 1, s / SAMPLE_STEP));
      const i = Math.min(list.length - 2, Math.floor(f));
      const a = list[i]!;
      const b = list[i + 1]!;
      const t = f - i;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: a.dx + (b.dx - a.dx) * t, dz: a.dz + (b.dz - a.dz) * t };
    };
    for (const side of [1, -1]) {
      const edge = (s: number) => {
        const p = point(s);
        const n = Math.hypot(p.dx, p.dz) || 1;
        const w = waterHalfWidth(id, s, length) - 0.05;
        return { x: p.x - (p.dz / n) * w * side, z: p.z + (p.dx / n) * w * side, beyond: Math.hypot(p.x, p.z) > WALK_RADIUS };
      };
      for (let k = 0; k < at.length - 1; k++) {
        const mid = (at[k]! + at[k + 1]!) / 2;
        if (crossings.some((x) => mid > x.from && mid < x.to)) continue;
        const a = edge(at[k]!);
        const b = edge(at[k + 1]!);
        // Beyond the basin's edge (the spring's hill, the gorge) nobody walks.
        if (a.beyond && b.beyond) continue;
        out.push({ kind: 'segment', ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 0.12 });
      }
    }
    for (const { c } of crossings) {
      for (const along of [-c.halfWidth - 0.04, c.halfWidth + 0.04]) {
        const w = waterHalfWidth(id, list[c.i]!.s, length) + 0.1;
        out.push({ kind: 'segment', ax: c.x + c.dx * along - c.dz * w, az: c.z + c.dz * along + c.dx * w, bx: c.x + c.dx * along + c.dz * w, bz: c.z + c.dz * along - c.dx * w, r: 0.06 });
      }
    }
  }
  return out;
}

export function buildKali(cache: AssetCache, terrainMaterial: THREE.Material): KaliSet {
  const group = new THREE.Group();
  group.name = 'kali';
  const tex = riverTexture();
  const waterMat = cache.material('kali:water', () => new THREE.MeshStandardMaterial({ color: '#ffffff', map: tex, transparent: true, roughness: 0.2, metalness: 0.05, depthWrite: false }));
  const ribbons = new Map<KaliId, THREE.Mesh>();
  // The banks use the terrain's own material (so the season's tint is the same), drawn just
  // in front of it where the two meet.
  const bankMat = (terrainMaterial as THREE.MeshStandardMaterial).clone();
  bankMat.polygonOffset = true;
  bankMat.polygonOffsetFactor = -1;
  bankMat.polygonOffsetUnits = -1;
  // Four draws in all: both banks, everything solid (reeds, stones, the spring's rocks, the
  // stepping stones and the bridge), the spring stream with its little fall, and the spill.
  const banks = new THREE.Mesh(cache.geometry('kali:banks', () => mergeGeometries([banksGeometry('spring'), banksGeometry('spill')])!), bankMat);
  banks.receiveShadow = true;
  banks.name = 'kali:banks';
  const props = new THREE.Mesh(
    cache.geometry('kali:props', () => mergeParts([...KALI_IDS.map(bankDressing).filter((g): g is THREE.BufferGeometry => g !== null), springGeometry(), ...CROSSINGS.map((c) => (c.kind === 'stones' ? stonesGeometry(c) : bridgeGeometry(c)))])),
    cache.lowPoly,
  );
  props.castShadow = true;
  props.receiveShadow = true;
  props.name = 'kali:props';
  // Where the spring stream drops into a low embung (dry season), a little fall.
  const mouth = KALI.spring[KALI.spring.length - 1]!;
  const mouthW = waterHalfWidth('spring', mouth.s, kaliLength('spring')) + 0.3;
  const fall = () => flowStrip(new THREE.Vector3(mouth.x, MOUTH_LEVEL + 0.02, mouth.z), new THREE.Vector3(mouth.x + mouth.dx * 0.25, EMBUNG_LEVEL.dry - 0.02, mouth.z + mouth.dz * 0.25), mouthW * 2, true);
  for (const id of KALI_IDS) {
    const water = new THREE.Mesh(cache.geometry(`kali:water:${id}`, () => (id === 'spring' ? mergeGeometries([ribbonGeometry(id), fall()])! : ribbonGeometry(id))), waterMat);
    water.renderOrder = 2;
    water.name = `kali:water:${id}`;
    ribbons.set(id, water);
    group.add(water);
  }
  group.add(banks, props);
  const colliders = waterColliders();
  return {
    group,
    colliders,
    floorAt(x, z) {
      for (const c of CROSSINGS) {
        const at = onCrossing(c, x, z);
        if (at) return deckHeight(c, at.u);
      }
      return null;
    },
    setSeason(season) {
      ribbons.get('spill')!.visible = season === 'rainy';
      bankMat.color.copy((terrainMaterial as THREE.MeshStandardMaterial).color);
    },
    update(dt) {
      tex.offset.y = (tex.offset.y - dt * 0.45) % 1000;
    },
  };
}
