import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import { namePlaque } from '../rendering/signText';
import { mark } from '../i18n/i18n';
import type { Collider } from './colliders';
import { FACILITY_SITES } from './layout';
import { terrainHeight } from './terrain';
import { Frame, toWorldColliders, type LocalCollider } from './walkIn';
import { WARUNG_FRAME } from './warung';

/**
 * The market square (v1.14): where the west road meets the gapura, Bu Sari's stall (selling)
 * and the seed kiosk (buying) face each other across the road, with Mbok Ijah's warung and a
 * fruit stall beside them, a paved square between, an archway with the market's name where the
 * road comes in from the village, and pennants strung over the road. Its people (the stall
 * keepers, shoppers and the buyers who queue at Bu Sari's) are in marketCrowd.ts.
 */

const WOOD = '#8a5a34';
const WOOD_DARK = '#5e3b22';
const BAMBOO = '#c9ad6a';
const PENNANTS = ['#d0302a', '#f4f0e6', '#f2b531', '#2f6fb0', '#3f8a3a'];

/** The fruit stall: a table under a big striped market umbrella, baskets of fruit. Local front +z. */
export const FRUIT_STALL = { x: -30.4, z: 2.5, rotY: 0, width: 2.8, depth: 1.8 } as const;
/** The archway where the road comes into the market from the village. */
export const MARKET_ARCH = { x: -20.6, z: 6.1, halfSpan: 1.8 } as const;

/** The paved square, between the stalls' fronts on both sides of the road. */
const PAVING = { minX: -32.6, maxX: -20.8, minZ: 3.85, maxZ: 8.45 } as const;

function fruitStallGeometry(): THREE.BufferGeometry {
  const rng = createRng(1415);
  const parts: THREE.BufferGeometry[] = [];
  // The table and its legs.
  parts.push(paint(new THREE.BoxGeometry(2.4, 0.07, 1.0), WOOD, { position: [0, 0.82, 0.2] }, 0.05, rng));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.07, 0.82, 0.07), WOOD_DARK, { position: [sx * 1.1, 0.41, 0.2 + sz * 0.42] }));
  parts.push(paint(new THREE.BoxGeometry(2.3, 0.3, 0.03), '#e9c45a', { position: [0, 0.6, 0.71] }));
  // Baskets of fruit: bananas, mangoes, rambutan, oranges, salak.
  const fruit: Array<[string, number, number]> = [
    ['#f3d250', -0.85, 0.32],
    ['#f2a33a', -0.3, 0.42],
    ['#d0302a', 0.25, 0.32],
    ['#f28c38', 0.8, 0.42],
    ['#6b3a22', 0.55, -0.02],
  ];
  for (const [color, x, z] of fruit) {
    parts.push(paint(new THREE.CylinderGeometry(0.26, 0.2, 0.16, 9), '#b08a4f', { position: [x, 0.94, z] }, 0.06, rng));
    for (let k = 0; k < 6; k++) parts.push(paint(new THREE.IcosahedronGeometry(0.075, 0), color, { position: [x + (rng() - 0.5) * 0.28, 1.06 + rng() * 0.05, z + (rng() - 0.5) * 0.24] }, 0.08, rng));
  }
  // A bunch of bananas hanging from the umbrella's pole.
  parts.push(paint(new THREE.CylinderGeometry(0.11, 0.07, 0.3, 7), '#e9c43a', { position: [0.12, 1.65, -0.22] }));
  // The umbrella: a pole and a canopy in orange and white panels.
  parts.push(paint(new THREE.CylinderGeometry(0.04, 0.05, 2.5, 6), '#d9d2c0', { position: [0, 1.25, -0.28] }));
  const panels = 10;
  for (let i = 0; i < panels; i++) {
    const g = paint(new THREE.ConeGeometry(1.75, 0.5, panels, 1, true, (i / panels) * Math.PI * 2, (Math.PI * 2) / panels), i % 2 ? '#f6ecd3' : '#e8762f', { position: [0, 2.6, -0.28] });
    parts.push(g);
  }
  // Crates of produce on the ground beside the table.
  for (const [x, z, c] of [[-1.45, -0.35, '#f3d250'], [1.45, -0.3, '#d0302a']] as const) {
    parts.push(paint(new THREE.BoxGeometry(0.5, 0.32, 0.4), '#9a6b3c', { position: [x, 0.16, z] }, 0.06, rng));
    for (let k = 0; k < 4; k++) parts.push(paint(new THREE.IcosahedronGeometry(0.07, 0), c, { position: [x + (rng() - 0.5) * 0.3, 0.36, z + (rng() - 0.5) * 0.2] }));
  }
  return mergeParts(parts);
}

/** Two bamboo poles with tall flags, and a beam between them for the market's sign. */
function archGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const h = MARKET_ARCH.halfSpan;
  for (const s of [-1, 1]) {
    parts.push(paint(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 7), BAMBOO, { position: [0, 2.3, s * h] }));
    // An umbul-umbul: a long narrow flag down the pole, red over white.
    parts.push(paint(new THREE.BoxGeometry(0.02, 1.0, 0.42), '#d0302a', { position: [0, 3.75, s * (h + 0.26)] }));
    parts.push(paint(new THREE.BoxGeometry(0.02, 1.0, 0.42), '#f4f0e6', { position: [0, 2.75, s * (h + 0.26)] }));
    parts.push(paint(new THREE.ConeGeometry(0.12, 0.3, 6), '#f2b531', { position: [0, 4.75, s * h] }));
  }
  parts.push(paint(new THREE.BoxGeometry(0.16, 0.16, h * 2 + 0.3), WOOD_DARK, { position: [0, 3.2, 0] }));
  return mergeParts(parts);
}

/** A string of small triangular pennants from a to b, sagging in the middle. */
function pennantString(ax: number, az: number, ay: number, bx: number, bz: number, by: number, rng: () => number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.max(4, Math.round(len / 0.42));
  const yaw = Math.atan2(bx - ax, bz - az);
  const yAt = (t: number): number => ay + (by - ay) * t - 0.35 * Math.sin(Math.PI * t);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    if (i < n) {
      // The thread between this pennant and the next.
      const t2 = (i + 1) / n;
      const seg = paint(new THREE.CylinderGeometry(0.008, 0.008, len / n, 3), '#5e3b22');
      seg.rotateX(Math.PI / 2 - Math.atan2(yAt(t2) - yAt(t), len / n));
      seg.rotateY(yaw);
      seg.translate(ax + (bx - ax) * (t + t2) * 0.5, (yAt(t) + yAt(t2)) / 2, az + (bz - az) * (t + t2) * 0.5);
      parts.push(seg);
    }
    if (i === 0 || i === n) continue;
    const flag = new THREE.BufferGeometry();
    flag.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.12, 0, 0, 0.12, 0, -0.26, 0, 0, 0, 0.12, 0, 0, -0.12, 0, -0.26, 0], 3));
    flag.computeVertexNormals();
    const g = paint(flag, PENNANTS[Math.floor(rng() * PENNANTS.length)]!);
    g.rotateY(yaw);
    g.translate(x, yAt(t), z);
    parts.push(g);
  }
  return parts;
}

/** The square's paving: square stones in a few shades of a pale grey sand. */
function pavingGeometry(): THREE.BufferGeometry {
  const rng = createRng(1416);
  const positions: number[] = [];
  const colors: number[] = [];
  const shades = ['#d9d1bd', '#cfc6b0', '#e2dac6', '#c8bea7'].map((c) => new THREE.Color(c));
  const tile = 1.0;
  const gap = 0.06;
  for (let x = PAVING.minX; x < PAVING.maxX - 0.01; x += tile) {
    for (let z = PAVING.minZ; z < PAVING.maxZ - 0.01; z += tile) {
      const x1 = Math.min(x + tile, PAVING.maxX) - gap;
      const z1 = Math.min(z + tile, PAVING.maxZ) - gap;
      const c = shades[Math.floor(rng() * shades.length)]!;
      const corners = [
        [x + gap, z + gap],
        [x1, z + gap],
        [x1, z1],
        [x + gap, z1],
      ] as const;
      const y = (p: readonly [number, number]): number => terrainHeight(p[0], p[1]) + 0.035;
      for (const tri of [
        [0, 2, 1],
        [0, 3, 2],
      ]) {
        for (const k of tri) {
          const p = corners[k]!;
          positions.push(p[0], y(p), p[1]);
          colors.push(c.r, c.g, c.b);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export interface MarketSquareSet {
  group: THREE.Group;
  /** Solid for the farmer and the villagers: the fruit stall, the arch's poles, the crates. */
  colliders: Collider[];
}

export function buildMarketSquare(cache: AssetCache): MarketSquareSet {
  const group = new THREE.Group();
  group.name = 'market-square';
  const rng = createRng(1417);

  const paving = new THREE.Mesh(
    cache.geometry('market:paving', pavingGeometry),
    cache.material('market:paving', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })),
  );
  paving.receiveShadow = true;
  paving.name = 'market:paving';
  group.add(paving);

  const fruitFrame = new Frame(FRUIT_STALL.x, FRUIT_STALL.z, 0, FRUIT_STALL.rotY);
  const fruit = new THREE.Mesh(cache.geometry('market:fruit-stall', fruitStallGeometry), cache.lowPoly);
  fruit.position.set(FRUIT_STALL.x, terrainHeight(FRUIT_STALL.x, FRUIT_STALL.z), FRUIT_STALL.z);
  fruit.rotation.y = FRUIT_STALL.rotY;
  fruit.castShadow = true;
  fruit.receiveShadow = true;
  fruit.name = 'market:fruit-stall';
  group.add(fruit);

  // The arch runs across the road: its local z is along the poles' line (north–south here).
  const arch = new THREE.Mesh(cache.geometry('market:arch', archGeometry), cache.lowPoly);
  arch.position.set(MARKET_ARCH.x, terrainHeight(MARKET_ARCH.x, MARKET_ARCH.z), MARKET_ARCH.z);
  arch.castShadow = true;
  arch.name = 'market:arch';
  group.add(arch);
  const sign = namePlaque(mark('Village Market'), mark('Buyers · seeds · warung'), 1.7, 0.5);
  if (sign) {
    sign.position.set(MARKET_ARCH.x + 0.12, arch.position.y + 2.72, MARKET_ARCH.z);
    sign.rotation.y = Math.PI / 2;
    group.add(sign);
    const back = sign.clone();
    back.position.x = MARKET_ARCH.x - 0.12;
    back.rotation.y = -Math.PI / 2;
    group.add(back);
  }

  // Pennants over the road between the stalls' front posts.
  const seed = new Frame(FACILITY_SITES['seed-shop'].x, FACILITY_SITES['seed-shop'].z, 0, FACILITY_SITES['seed-shop'].rotY);
  const stall = new Frame(FACILITY_SITES.market.x, FACILITY_SITES.market.z, 0, FACILITY_SITES.market.rotY);
  const strings: Array<[{ x: number; z: number }, { x: number; z: number }]> = [
    [seed.toWorld(1.48, 0.95), stall.toWorld(-1.5, 0.9)],
    [seed.toWorld(-1.48, 0.95), stall.toWorld(1.5, 0.9)],
    [fruitFrame.toWorld(0, -0.28), WARUNG_FRAME.toWorld(0.9, 0.9)],
    [{ x: MARKET_ARCH.x, z: MARKET_ARCH.z - MARKET_ARCH.halfSpan }, seed.toWorld(1.48, 0.95)],
    [{ x: MARKET_ARCH.x, z: MARKET_ARCH.z + MARKET_ARCH.halfSpan }, stall.toWorld(-1.5, 0.9)],
  ];
  const pennants = strings.flatMap(([a, b]) => pennantString(a.x, a.z, terrainHeight(a.x, a.z) + 2.55, b.x, b.z, terrainHeight(b.x, b.z) + 2.45, rng));
  const bunting = new THREE.Mesh(mergeParts(pennants), cache.lowPoly);
  bunting.name = 'market:pennants';
  group.add(bunting);

  const fruitColliders: LocalCollider[] = [
    { kind: 'box', minX: -1.25, maxX: 1.25, minZ: -0.36, maxZ: 0.76 },
    { kind: 'circle', x: -1.45, z: -0.35, r: 0.32 },
    { kind: 'circle', x: 1.45, z: -0.3, r: 0.32 },
    { kind: 'circle', x: 0, z: -0.28, r: 0.1 },
  ];
  const colliders: Collider[] = [
    ...toWorldColliders(fruitFrame, fruitColliders),
    { kind: 'circle', x: MARKET_ARCH.x, z: MARKET_ARCH.z - MARKET_ARCH.halfSpan, r: 0.16 },
    { kind: 'circle', x: MARKET_ARCH.x, z: MARKET_ARCH.z + MARKET_ARCH.halfSpan, r: 0.16 },
  ];
  return { group, colliders };
}
