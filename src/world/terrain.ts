import * as THREE from 'three';
import { REGION_AREAS, distanceToSegment, type RegionArea } from '../config/worldMap';
import { smoothstep } from '../core/math';
import { createRng } from '../core/rng';
import { FACILITY_SITES, FENCE, LEVEL_GROUND, POND, distanceToPath, insideSawah, sawahGround } from './layout';
import { villageGround } from './village';
import { pondTexture } from '../rendering/water';
import { carveKali, nearKali } from './kali';

export const TERRAIN_SIZE = 340;
const OUTER = REGION_AREAS.filter((r) => r.id !== 'tropical-lowland');

function rolling(x: number, z: number): number {
  return 0.55 * Math.sin(x * 0.075) * Math.cos(z * 0.068) + 0.4 * Math.sin(x * 0.13 + 1.3) + 0.32 * Math.cos(z * 0.11 + 0.7) + 0.22 * Math.sin((x + z) * 0.2);
}

/** How strongly a point belongs to a region’s plateau or its pass, and the ground height there. */
function regionInfluence(r: RegionArea, x: number, z: number): { weight: number; height: number; inner: number; centre: number } {
  const dc = Math.hypot(x - r.cx, z - r.cz);
  const inner = 1 - smoothstep(r.radius - 2, r.radius + 10, dc);
  let corridor = 0;
  let corridorHeight = 0;
  if (r.corridor) {
    const { d, t } = distanceToSegment(x, z, r.corridor);
    corridor = 1 - smoothstep(r.corridor.halfWidth + 1, r.corridor.halfWidth + 9, d);
    corridorHeight = r.height * smoothstep(0.12, 0.8, t);
  }
  const weight = Math.max(inner, corridor);
  const height = inner >= corridor ? r.height : corridorHeight;
  return { weight, height, inner, centre: dc };
}

/**
 * Deterministic height field. The farm clearing is flat; hills ring the lowland basin; each
 * outer region sits on its own plateau, reached by a pass that ramps up to it. v1.9: the kali
 * is cut into it (kali.ts).
 */
export function terrainHeight(x: number, z: number): number {
  return carveKali(x, z, naturalHeight(x, z), naturalHeight);
}

/** The ground as it lies without the kali: what the kali's water levels are worked out from. */
export function naturalHeight(x: number, z: number): number {
  const base = rolling(x, z);
  const farmDist = Math.hypot(x + 3, z);
  // v1.14: the market square is level like the farm, easing into the rolling ground round it.
  let h = base * smoothstep(16, 30, farmDist) * (1 - marketLevel(x, z));
  let regionWeight = 0;
  let plateau = 0;
  for (const r of OUTER) {
    const inf = regionInfluence(r, x, z);
    if (inf.weight > regionWeight) {
      regionWeight = inf.weight;
      // Gentle bumps inside regions, but flat where the plots are.
      plateau = inf.height + base * 0.35 * smoothstep(12, 22, inf.centre) * inf.inner;
    }
  }
  const radius = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const hills = smoothstep(46, 72, radius) * (7 + 3 * Math.sin(angle * 3 + 0.6) + 2 * Math.sin(angle * 7) + 1.5 * Math.sin(x * 0.05) * Math.cos(z * 0.06));
  h = h * (1 - regionWeight) + hills * (1 - regionWeight) + plateau * regionWeight;
  h += smoothstep(140, 168, radius) * 16;
  const pondDist = Math.hypot(x - POND.x, z - POND.z);
  h -= (1 - smoothstep(POND.radius - 3, POND.radius + 1.5, pondDist)) * 1.5;
  // The paddy terraces (v1.4) are raised and level, stepping down towards the embung.
  const sawah = sawahGround(x, z);
  if (sawah.weight > 0) h += (sawah.level - h) * sawah.weight;
  return h;
}

/**
 * How much the ground is levelled (v1.14: the market square and the worker hut's yard): 1 on
 * them, easing to 0 round them.
 */
function marketLevel(x: number, z: number): number {
  let level = 0;
  for (const r of LEVEL_GROUND) {
    const dx = Math.max(r.minX - x, 0, x - r.maxX);
    const dz = Math.max(r.minZ - z, 0, z - r.maxZ);
    level = Math.max(level, 1 - smoothstep(0, 6, Math.hypot(dx, dz)));
  }
  return level;
}

/**
 * The terrain mesh sits a little lower under the paddies: its triangles are a few metres
 * across, so the terraces' own earth blocks (world/sawah.ts) draw the crisp steps on top.
 */
function meshHeight(x: number, z: number): number {
  const h = terrainHeight(x, z) - (insideSawah(x, z, -0.1) ? 0.4 : 0);
  // v1.9: likewise under the kali, so no coarse triangle of ground covers its water; its banks
  // are drawn on top (kaliView.ts).
  const k = nearKali(x, z, naturalHeight);
  if (k && k.d < k.w + KALI_MESH_DROP) return Math.min(h, k.level - 0.12);
  return h;
}

/** How far out from the water the terrain mesh is kept below it (the drawn banks cover it). */
export const KALI_MESH_DROP = 1.4;

/** Which outer region (if any) dominates a point, for colouring. */
function regionTint(x: number, z: number): { id: string; w: number } {
  let best = { id: 'tropical-lowland', w: 0 };
  for (const r of OUTER) {
    const inf = regionInfluence(r, x, z);
    if (inf.inner > best.w) best = { id: r.id, w: inf.inner };
  }
  return best;
}

const GRASS_A = new THREE.Color('#78b04a');
const GRASS_B = new THREE.Color('#5d9a3c');
const GRASS_DRY = new THREE.Color('#a4b85a');
const DIRT = new THREE.Color('#b08a5a');
const FIELD_FLOOR = new THREE.Color('#8fa850');
const SAND = new THREE.Color('#d9c48d');
const MUD = new THREE.Color('#8a7a52');
const HILL = new THREE.Color('#4f8a3a');
const HIGHLAND = new THREE.Color('#3f8f52');
const HIGHLAND_TERRACE = new THREE.Color('#2f7442');
const SPICE = new THREE.Color('#4b7a35');
const ORCHARD = new THREE.Color('#86a845');
/** v1.13: the village's swept earth, and the field's beds inside the fence. */
const EARTH_A = new THREE.Color('#c2a877');
const EARTH_B = new THREE.Color('#b0956a');
const FIELD_EARTH = new THREE.Color('#a38a62');

/**
 * The ground's colour at a point (before the season's tint and each triangle's small random
 * shade): grass, the regions' own greens, paths, the farm, the sandy embung shore, the kali's
 * wet banks. v1.9: shared with the kali's banks, which are drawn over the terrain.
 */
const earth = new THREE.Color();

export function groundColour(cx: number, cy: number, cz: number, c: THREE.Color): THREE.Color {
  c.copy(GRASS_A).lerp(GRASS_B, 0.5 + 0.5 * Math.sin(cx * 0.31 + cz * 0.17) * Math.cos(cz * 0.23));
  c.lerp(GRASS_DRY, 0.25 * (0.5 + 0.5 * Math.sin(cx * 0.05 - cz * 0.09)));
  const tint = regionTint(cx, cz);
  if (tint.id === 'highland-plantation') {
    const terrace = Math.sin(cz * 1.1 + Math.sin(cx * 0.15) * 2) > 0.55 ? HIGHLAND_TERRACE : HIGHLAND;
    c.lerp(terrace, tint.w * 0.8);
  } else if (tint.id === 'spice-garden') c.lerp(SPICE, tint.w * 0.75);
  else if (tint.id === 'fruit-orchard') c.lerp(ORCHARD, tint.w * 0.6);
  else if (cy > 2.5) c.lerp(HILL, Math.min(1, (cy - 2.5) / 6));
  // v1.13: inside the village the ground is bare earth, so what can be used stands out on it and
  // the grass beyond shows where the village ends.
  const village = villageGround(cx, cz);
  if (village > 0) c.lerp(earth.copy(EARTH_A).lerp(EARTH_B, 0.5 + 0.5 * Math.sin(cx * 0.43 + 1.1) * Math.cos(cz * 0.37)), village * 0.94);
  const inField = cx > FENCE.minX && cx < FENCE.maxX && cz > FENCE.minZ && cz < FENCE.maxZ;
  if (inField) c.lerp(village > 0.5 ? FIELD_EARTH : FIELD_FLOOR, 0.55);
  const pathD = distanceToPath(cx, cz);
  if (pathD < 1.25) c.lerp(DIRT, 1 - smoothstep(0.7, 1.25, pathD) * 0.6);
  for (const r of OUTER) {
    if (!r.corridor) continue;
    const d = distanceToSegment(cx, cz, r.corridor).d;
    if (d < 2.2) c.lerp(DIRT, (1 - smoothstep(1.2, 2.2, d)) * 0.7);
    const dc = Math.hypot(cx - r.cx, cz - r.cz);
    if (dc < 12) c.lerp(DIRT, (1 - smoothstep(6, 12, dc)) * 0.35);
  }
  for (const site of Object.values(FACILITY_SITES)) {
    const d = Math.hypot(cx - site.x, cz - site.z);
    const rr = Math.max(site.width, site.depth) / 2 + 1.2;
    if (d < rr) c.lerp(DIRT, (1 - smoothstep(rr - 1.2, rr, d)) * 0.45);
  }
  const pondD = Math.hypot(cx - POND.x, cz - POND.z);
  if (pondD < POND.radius + 1.6) c.lerp(SAND, 1 - smoothstep(POND.radius - 0.5, POND.radius + 1.6, pondD));
  // v1.9: the kali's wet banks.
  const kali = nearKali(cx, cz, naturalHeight);
  if (kali && kali.d < kali.w + 2.2) c.lerp(MUD, (1 - smoothstep(kali.w + 0.6, kali.w + 2.2, kali.d)) * 0.6);
  return c;
}

export function buildTerrain(): THREE.Mesh {
  const segments = 128;
  const plane = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segments, segments);
  plane.rotateX(-Math.PI / 2);
  const pos = plane.getAttribute('position');
  const rng = createRng(7);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + (rng() - 0.5) * 0.8;
    const z = pos.getZ(i) + (rng() - 0.5) * 0.8;
    pos.setXYZ(i, x, meshHeight(x, z), z);
  }
  const geo = plane.toNonIndexed();
  plane.dispose();
  geo.deleteAttribute('uv');

  const p = geo.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    groundColour(cx, cy, cz, c);
    c.offsetHSL(0, 0, (rng() - 0.5) * 0.035);
    for (let v = 0; v < 3; v++) colors.set([c.r, c.g, c.b], (i + v) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * The embung's water. v1.13: the same water as the kali that runs into it (its colour, its light
 * streaks, how much it lets through), drifting gently; until then a flat, darker blue.
 */
export function buildWater(): THREE.Mesh {
  const geo = new THREE.CircleGeometry(POND.radius + 0.6, 28);
  geo.rotateX(-Math.PI / 2);
  // The ripples about 1.6 m apart, as the kali's streaks are.
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.6, uv.getY(i) * 2.6);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: pondTexture(), transparent: true, roughness: 0.2, metalness: 0.05, depthWrite: false });
  const water = new THREE.Mesh(geo, mat);
  water.renderOrder = 2;
  water.position.set(POND.x, -0.62, POND.z);
  water.name = 'pond';
  return water;
}

/**
 * The lowest ground under a round footprint (centre plus eight points on its edge). Objects
 * set on it sink a little on their uphill side instead of hanging over the downhill side.
 */
export function groundUnder(x: number, z: number, radius: number): number {
  let low = terrainHeight(x, z);
  if (radius <= 0) return low;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    low = Math.min(low, terrainHeight(x + Math.cos(a) * radius, z + Math.sin(a) * radius));
  }
  return low;
}

/** The lowest ground under a rectangle (its corners, edge midpoints and centre). */
export function groundUnderRect(minX: number, maxX: number, minZ: number, maxZ: number): number {
  let low = Infinity;
  for (const fx of [0, 0.5, 1]) {
    for (const fz of [0, 0.5, 1]) low = Math.min(low, terrainHeight(minX + (maxX - minX) * fx, minZ + (maxZ - minZ) * fz));
  }
  return low;
}
