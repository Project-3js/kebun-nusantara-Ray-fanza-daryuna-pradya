import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { createRng } from '../core/rng';
import { smoothstep } from '../core/math';
import { mergeParts, paint } from '../rendering/geometry';
import type { Collider } from './colliders';
import type { LightSource } from './torchLights';
import { terrainHeight, naturalHeight } from './terrain';
import { kaliKeepOut } from './kali';
import { GATE_SIGN, POND, insideSawah } from './layout';
import { DISCOVERIES, FORAGE_SPOTS } from '../config/exploration';
import { NATURE_TREES, WEED_PATCHES } from '../config/nature';
import { NPCS } from '../config/npcs';
import { plotLayout } from '../config/gameConfig';
import { GAPURAS, GAPURA_HALF_SPAN, GAPURA_PILLAR, STREET_LAMPS, VILLAGE_ROADS, distanceToRoadEdge, gapuraPillars, villageEdgePoint, type Gapura, type StreetLamp, type VillageRoad } from './village';

/**
 * Draws the village (v1.13): its roads on the ground, the gapura, street lamps and boundary
 * stones. The lamps and the gapura's lanterns light up at night through the same pool of
 * lights as the farmer's torches (StructureRenderer.setFixedLights).
 */

/** Each road a little above the one before it, so where two meet the bigger one lies on top. */
const ROAD_LIFT = 0.05;
const ROAD_ORDER: Record<string, number> = { 'south-lane': 0, 'sawah-lane': 1, 'market-lane': 2, 'house-path': 3, 'west-road': 4, 'north-road': 5, 'east-road': 6 };
/** The worn edge of a road, darker than its middle (metres in from each side). */
const SHOULDER = 0.26;
const ROAD_MIDDLE = new THREE.Color('#d8c8a4');
const ROAD_MIDDLE_B = new THREE.Color('#cdbb93');
const ROAD_EDGE = new THREE.Color('#9c7f55');

const WOOD_DARK = '#5e3b22';
const IRON = '#36443c';
const SHADE = '#2f5a46';
const PLASTER = '#efe8da';
const BRICK = '#a8432f';
const FLAG_RED = '#d0302a';
const FLAG_WHITE = '#f4f0e6';
const STONE_WHITE = '#e9e3d3';

/** Where a lamp's light hangs (local: the arm reaches out along +z). */
const LAMP_HEAD = { y: 2.62, out: 0.66 } as const;
/** Where a gapura's lantern hangs under its beam (local). */
const GAPURA_LANTERN_Y = 2.55;

/** One road as a strip on the ground: shoulder, middle, shoulder; faded out at a far end. */
function roadGeometry(road: VillageRoad, lift: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    road.points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const length = curve.getLength();
  const steps = Math.max(2, Math.ceil(length / 0.6));
  const pts = curve.getSpacedPoints(steps);
  const half = road.width / 2;
  // A thin soft rim (fading into the ground), the darker worn shoulder, the light middle.
  const across = [-half, -half + 0.1, -half + SHOULDER, half - SHOULDER, half - 0.1, half];
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const rng = createRng(road.id.length * 97 + Math.round(length));
  const c = new THREE.Color();
  for (let i = 0; i <= steps; i++) {
    const p = pts[i]!;
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(steps, i + 1)]!;
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    const along = (i / steps) * length;
    const fade = road.fadeOut ? 1 - smoothstep(length - road.fadeOut, length, along) : 1;
    const shade = (rng() - 0.5) * 0.05;
    for (let k = 0; k < across.length; k++) {
      const o = across[k]!;
      const x = p.x - dz * o;
      const z = p.z + dx * o;
      positions.push(x, terrainHeight(x, z) + lift, z);
      const rim = k === 0 || k === across.length - 1;
      const shoulder = rim || k === 1 || k === across.length - 2;
      if (shoulder) c.copy(ROAD_EDGE);
      else c.copy(ROAD_MIDDLE).lerp(ROAD_MIDDLE_B, 0.5 + 0.5 * Math.sin(along * 0.9 + k * 1.7));
      c.offsetHSL(0, 0, shade);
      // The rim fades into the ground; at a road's far end, all of it does.
      colors.push(c.r, c.g, c.b, (rim ? 0 : 1) * fade);
    }
  }
  const row = across.length;
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < row - 1; k++) {
      const v = i * row + k;
      // Wound to face up.
      index.push(v, v + 1, v + row, v + 1, v + row + 1, v + row);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function roadsGeometry(): THREE.BufferGeometry {
  const parts = VILLAGE_ROADS.map((r) => roadGeometry(r, ROAD_LIFT + (ROAD_ORDER[r.id] ?? 0) * 0.004));
  const merged = mergeGeometriesIndexed(parts);
  merged.computeBoundingSphere();
  return merged;
}

function mergeGeometriesIndexed(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (const p of parts) {
    const base = positions.length / 3;
    positions.push(...(p.getAttribute('position').array as Float32Array));
    normals.push(...(p.getAttribute('normal').array as Float32Array));
    colors.push(...(p.getAttribute('color').array as Float32Array));
    for (const i of p.getIndex()!.array) index.push(i + base);
    p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(index);
  return g;
}

/** A village street lamp: a wooden post, an arm out over the road, a tin shade and its bulb. */
function lampParts(lamp: StreetLamp, base: number): { body: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] } {
  const body: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const place = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    g.rotateY(lamp.facing);
    g.translate(lamp.x, base, lamp.z);
    return g;
  };
  body.push(place(paint(new THREE.BoxGeometry(0.34, 0.26, 0.34), '#c9c2b2', { position: [0, 0.1, 0] })));
  body.push(place(paint(new THREE.BoxGeometry(0.14, 2.9, 0.14), WOOD_DARK, { position: [0, 1.45, 0] })));
  body.push(place(paint(new THREE.BoxGeometry(0.07, 0.07, 0.78), IRON, { position: [0, 2.86, 0.34] })));
  body.push(place(paint(new THREE.BoxGeometry(0.05, 0.05, 0.5), IRON, { position: [0, 2.68, 0.17], rotation: [Math.PI / 4, 0, 0] })));
  body.push(place(paint(new THREE.CylinderGeometry(0.06, 0.3, 0.2, 8, 1, true), SHADE, { position: [0, LAMP_HEAD.y + 0.14, LAMP_HEAD.out] })));
  body.push(place(paint(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 4), IRON, { position: [0, 2.79, LAMP_HEAD.out] })));
  glow.push(place(paint(new THREE.IcosahedronGeometry(0.11, 0), '#ffe6b0', { position: [0, LAMP_HEAD.y, LAMP_HEAD.out] })));
  return { body, glow };
}

/** Where a lamp's light is, in the world. */
export function lampLight(lamp: StreetLamp): LightSource {
  const base = terrainHeight(lamp.x, lamp.z);
  return { id: `village:lamp:${lamp.id}`, x: lamp.x + Math.sin(lamp.facing) * LAMP_HEAD.out, y: base + LAMP_HEAD.y, z: lamp.z + Math.cos(lamp.facing) * LAMP_HEAD.out, flicker: 0.08 };
}

/**
 * A village gapura: two whitewashed pillars with red brick footings and caps, a beam across with
 * a string of red and white flags, and a lantern hanging in the middle.
 */
function gapuraParts(g: Gapura): { body: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] } {
  const body: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const base = Math.min(...gapuraPillars(g).map((p) => terrainHeight(p.x, p.z)));
  const place = (geo: THREE.BufferGeometry): THREE.BufferGeometry => {
    geo.rotateY(g.rotY);
    geo.translate(g.x, base, g.z);
    return geo;
  };
  const w = GAPURA_PILLAR * 2;
  for (const s of [-1, 1]) {
    const x = s * GAPURA_HALF_SPAN;
    body.push(place(paint(new THREE.BoxGeometry(w + 0.12, 0.55, w + 0.12), BRICK, { position: [x, 0.27, 0] }, 0.06, createRng(5))));
    body.push(place(paint(new THREE.BoxGeometry(w, 2.4, w), PLASTER, { position: [x, 1.75, 0] })));
    body.push(place(paint(new THREE.BoxGeometry(w + 0.1, 0.16, w + 0.1), BRICK, { position: [x, 3.0, 0] })));
    body.push(place(paint(new THREE.ConeGeometry(0.5, 0.5, 4), BRICK, { position: [x, 3.33, 0], rotation: [0, Math.PI / 4, 0] })));
  }
  const span = GAPURA_HALF_SPAN * 2 + w;
  body.push(place(paint(new THREE.BoxGeometry(span, 0.24, 0.26), WOOD_DARK, { position: [0, 2.86, 0] })));
  // Bunting: small red and white pennants along a string under the beam.
  const flags = 9;
  for (let i = 0; i < flags; i++) {
    const x = -GAPURA_HALF_SPAN + 0.3 + (i / (flags - 1)) * (GAPURA_HALF_SPAN * 2 - 0.6);
    const sag = 0.16 * (1 - Math.pow((x / GAPURA_HALF_SPAN) * 1.05, 2));
    const flag = new THREE.BufferGeometry();
    // Both faces, so it shows from either side of the gapura.
    flag.setAttribute('position', new THREE.Float32BufferAttribute([-0.11, 0, 0, 0.11, 0, 0, 0, -0.24, 0, 0.11, 0, 0, -0.11, 0, 0, 0, -0.24, 0], 3));
    flag.computeVertexNormals();
    body.push(place(paint(flag, i % 2 === 0 ? FLAG_RED : FLAG_WHITE, { position: [x, 2.72 - sag, 0.02] })));
  }
  // The lantern: a little wooden frame round a glowing box, on a short cord.
  body.push(place(paint(new THREE.BoxGeometry(0.03, 0.14, 0.03), WOOD_DARK, { position: [0, 2.68, 0] })));
  body.push(place(paint(new THREE.ConeGeometry(0.2, 0.12, 4), WOOD_DARK, { position: [0, GAPURA_LANTERN_Y + 0.2, 0], rotation: [0, Math.PI / 4, 0] })));
  glow.push(place(paint(new THREE.BoxGeometry(0.2, 0.26, 0.2), '#ffe1a0', { position: [0, GAPURA_LANTERN_Y, 0] })));
  return { body, glow };
}

export function gapuraLight(g: Gapura): LightSource {
  const base = Math.min(...gapuraPillars(g).map((p) => terrainHeight(p.x, p.z)));
  return { id: `village:gapura:${g.id}`, x: g.x, y: base + GAPURA_LANTERN_Y, z: g.z, flicker: 0.2 };
}

export interface BoundaryStone {
  id: string;
  x: number;
  z: number;
}

/**
 * White stones round the village's edge, about every three metres, except across a road, in the
 * kali or the embung, and where something of the farm's already stands.
 */
export function boundaryStones(): BoundaryStone[] {
  const keep = kaliKeepOut(naturalHeight);
  const plots = plotLayout();
  const clear = (x: number, z: number): boolean => {
    if (distanceToRoadEdge(x, z) < 1.0) return false;
    if (keep.band.some((c) => Math.hypot(x - c.x, z - c.z) < c.bank + 1.2)) return false;
    if (keep.approach.some((a) => Math.hypot(x - a.x, z - a.z) < 2)) return false;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.radius + 2.5 || insideSawah(x, z, 1.5)) return false;
    if (Math.hypot(x - GATE_SIGN.x, z - GATE_SIGN.z) < 3) return false;
    if (plots.some((p) => Math.hypot(x - p.x, z - p.z) < 2.8)) return false;
    if (NPCS.some((n) => Math.hypot(x - n.home.x, z - n.home.z) < 2.2)) return false;
    if (DISCOVERIES.some((d) => Math.hypot(x - d.x, z - d.z) < 3.5)) return false;
    if (FORAGE_SPOTS.some((f) => Math.hypot(x - f.x, z - f.z) < 2.8)) return false;
    if (WEED_PATCHES.some((w) => Math.hypot(x - w.x, z - w.z) < 2.6)) return false;
    if (NATURE_TREES.some((t) => Math.hypot(x - t.x, z - t.z) < 2)) return false;
    return true;
  };
  const out: BoundaryStone[] = [];
  // Walk the edge in small steps and drop a stone every ~3.1 m of it.
  const steps = 1440;
  let run = 3.1;
  let prev = villageEdgePoint(0, 0.012);
  for (let i = 1; i <= steps; i++) {
    const p = villageEdgePoint((i / steps) * Math.PI * 2, 0.012);
    run += Math.hypot(p.x - prev.x, p.z - prev.z);
    prev = p;
    if (run < 3.1) continue;
    run = 0;
    if (clear(p.x, p.z)) out.push({ id: `stone-${i}`, x: p.x, z: p.z });
  }
  return out;
}

function stoneParts(s: BoundaryStone, rng: () => number): THREE.BufferGeometry {
  const g = paint(new THREE.DodecahedronGeometry(0.2, 0), STONE_WHITE, { scale: [1, 0.85 + rng() * 0.3, 0.9 + rng() * 0.2], rotation: [0, rng() * Math.PI, 0] }, 0.08, rng);
  g.translate(s.x, terrainHeight(s.x, s.z) + 0.1, s.z);
  return g;
}

/** Something of the village that stands up (a lamp, a pillar, a stone): solid, and kept clear for building. */
export interface VillageDecor {
  id: string;
  x: number;
  z: number;
  r: number;
}

/** Every standing thing of the village with the circle it takes up. */
export function villageDecor(stones: readonly BoundaryStone[] = boundaryStones()): VillageDecor[] {
  return [
    ...STREET_LAMPS.map((l) => ({ id: `lamp:${l.id}`, x: l.x, z: l.z, r: 0.2 })),
    ...GAPURAS.flatMap((g) => gapuraPillars(g).map((p, i) => ({ id: `gapura:${g.id}:${i}`, x: p.x, z: p.z, r: GAPURA_PILLAR + 0.1 }))),
    ...stones.map((s) => ({ id: s.id, x: s.x, z: s.z, r: 0.22 })),
  ];
}

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Roads, gapura, lamps and stones, with what a saved building stands on left out. */
export class VillageView {
  readonly group = new THREE.Group();
  private readonly cache: AssetCache;
  private readonly glowMaterial: THREE.Material;
  private body: THREE.Mesh | null = null;
  private glow: THREE.Mesh | null = null;
  private readonly stones = boundaryStones();
  private readonly decor = villageDecor(this.stones);
  private hiddenKey = '-';
  private visibleDecor: VillageDecor[] = [];
  private lightList: LightSource[] = [];
  private colliderList: Collider[] = [];

  constructor(cache: AssetCache, glowMaterial: THREE.Material) {
    this.cache = cache;
    this.glowMaterial = glowMaterial;
    this.group.name = 'village';
    const roads = new THREE.Mesh(
      cache.geometry('village:roads', roadsGeometry),
      cache.material('village:road', () => new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })),
    );
    roads.name = 'village:roads';
    roads.receiveShadow = true;
    // After the ground, before the water.
    roads.renderOrder = 1;
    this.group.add(roads);
    this.sync([]);
  }

  /** Lamps and gapura lanterns that light up at night (those not hidden under a building). */
  get lights(): readonly LightSource[] {
    return this.lightList;
  }

  get colliders(): readonly Collider[] {
    return this.colliderList;
  }

  /** The circles nothing new may be built on (the lamps, pillars and stones standing now). */
  get obstacles(): ReadonlyArray<{ x: number; z: number; r: number }> {
    return this.visibleDecor;
  }

  /**
   * Leaves out whatever a placed building stands on. Lamps, gapura and stones came in v1.13, so a
   * farm saved before may have a building there: the building stays, the lamp makes way.
   */
  sync(footprints: readonly Rect[]): void {
    const hidden = new Set<string>();
    for (const d of this.decor) {
      for (const r of footprints) {
        const cx = Math.max(r.minX, Math.min(d.x, r.maxX));
        const cz = Math.max(r.minZ, Math.min(d.z, r.maxZ));
        if (Math.hypot(d.x - cx, d.z - cz) < d.r + 0.1) hidden.add(d.id);
      }
    }
    // A gapura stands or goes as a whole.
    for (const g of GAPURAS) if (hidden.has(`gapura:${g.id}:0`) || hidden.has(`gapura:${g.id}:1`)) hidden.add(`gapura:${g.id}`);
    const key = [...hidden].sort().join(',');
    if (key === this.hiddenKey) return;
    this.hiddenKey = key;
    const shown = (id: string): boolean => !hidden.has(id);
    const lamps = STREET_LAMPS.filter((l) => shown(`lamp:${l.id}`));
    const gapuras = GAPURAS.filter((g) => shown(`gapura:${g.id}`));
    const stones = this.stones.filter((s) => shown(s.id));
    this.visibleDecor = this.decor.filter((d) => (d.id.startsWith('gapura:') ? gapuras.some((g) => d.id.startsWith(`gapura:${g.id}:`)) : shown(d.id)));
    this.colliderList = this.visibleDecor.map((d) => ({ kind: 'circle' as const, x: d.x, z: d.z, r: d.r }));
    this.lightList = [...lamps.map(lampLight), ...gapuras.map(gapuraLight)];

    const body: THREE.BufferGeometry[] = [];
    const glow: THREE.BufferGeometry[] = [];
    for (const l of lamps) {
      const p = lampParts(l, terrainHeight(l.x, l.z));
      body.push(...p.body);
      glow.push(...p.glow);
    }
    for (const g of gapuras) {
      const p = gapuraParts(g);
      body.push(...p.body);
      glow.push(...p.glow);
    }
    const rng = createRng(1313);
    for (const s of stones) body.push(stoneParts(s, rng));
    this.replace(body.length ? mergeParts(body) : null, glow.length ? mergeParts(glow) : null);
  }

  private replace(body: THREE.BufferGeometry | null, glow: THREE.BufferGeometry | null): void {
    for (const m of [this.body, this.glow]) {
      if (!m) continue;
      this.group.remove(m);
      m.geometry.dispose();
    }
    this.body = body ? new THREE.Mesh(body, this.cache.lowPoly) : null;
    this.glow = glow ? new THREE.Mesh(glow, this.glowMaterial) : null;
    if (this.body) {
      this.body.name = 'village:decor';
      this.body.castShadow = true;
      this.body.receiveShadow = true;
      this.group.add(this.body);
    }
    if (this.glow) {
      this.glow.name = 'village:lamps';
      this.group.add(this.glow);
    }
  }
}
