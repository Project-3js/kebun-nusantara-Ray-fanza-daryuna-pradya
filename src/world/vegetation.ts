import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { createRng, randomRange } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import type { Collider } from './colliders';
import { REGION_AREAS } from '../config/worldMap';
import { GATE_SIGN, POND, POND_BEFORE_V14, insideSawah, isReservedForScenery } from './layout';
import { DECOR_CLEARANCE, NATURE_TREES, WEED_PATCHES } from '../config/nature';
import { groundUnder } from './terrain';
import { sceneryCleared, villageGrassCleared } from './clearings';

/** Coconut palm with a gently curved trunk and drooping fronds. */
function palmGeometry(): THREE.BufferGeometry {
  const rng = createRng(31);
  const parts: THREE.BufferGeometry[] = [];
  const segments = 6;
  let x = 0;
  let y = 0;
  for (let i = 0; i < segments; i++) {
    const h = 0.95;
    const lean = 0.06 + i * 0.035;
    parts.push(paint(new THREE.CylinderGeometry(0.15 - i * 0.012, 0.2 - i * 0.012, h, 6), i % 2 ? '#8b6a45' : '#7b5c3b', { position: [x + lean / 2, y + h / 2, 0], rotation: [0, 0, -lean * 0.6] }, 0.06, rng));
    x += lean;
    y += h * 0.97;
  }
  const crownX = x;
  const crownY = y;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng() * 0.3;
    const frond = paint(new THREE.BoxGeometry(0.42, 0.04, 2.3), i % 2 ? '#4f9a3a' : '#5fae44', undefined, 0.08, rng);
    frond.translate(0, 0, 1.1);
    // Bend the outer half of the frond downwards.
    const p = frond.getAttribute('position');
    for (let v = 0; v < p.count; v++) {
      const z = p.getZ(v);
      p.setY(v, p.getY(v) - Math.max(0, z - 0.4) * Math.max(0, z - 0.4) * 0.28);
      p.setX(v, p.getX(v) * (1 - Math.max(0, z - 1.4) * 0.45));
    }
    frond.rotateX(-0.25);
    frond.rotateY(a);
    frond.translate(crownX, crownY, 0);
    parts.push(frond);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    parts.push(paint(new THREE.IcosahedronGeometry(0.16, 0), '#6b4a26', { position: [crownX + Math.cos(a) * 0.18, crownY - 0.2, Math.sin(a) * 0.18] }));
  }
  return mergeParts(parts);
}

/** Banana plant: pseudo-stem with broad paddle leaves. */
function bananaGeometry(): THREE.BufferGeometry {
  const rng = createRng(41);
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(new THREE.CylinderGeometry(0.14, 0.2, 1.6, 7), '#7f9a4a', { position: [0, 0.8, 0] }, 0.06, rng));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rng() * 0.4;
    const leaf = paint(new THREE.BoxGeometry(0.55, 0.03, 1.6), i % 3 ? '#5fae44' : '#74bd4f', undefined, 0.08, rng);
    leaf.translate(0, 0, 0.8);
    const p = leaf.getAttribute('position');
    for (let v = 0; v < p.count; v++) {
      const z = p.getZ(v);
      p.setY(v, p.getY(v) - z * z * 0.18);
      p.setX(v, p.getX(v) * (1 - Math.max(0, z - 1.1) * 0.9));
    }
    leaf.rotateX(-0.75 + rng() * 0.25);
    leaf.rotateY(a);
    leaf.translate(0, 1.55 + rng() * 0.15, 0);
    parts.push(leaf);
  }
  parts.push(paint(new THREE.ConeGeometry(0.16, 0.42, 6), '#7a2e3e', { position: [0.28, 1.25, 0], rotation: [0, 0, 2.6] }));
  for (let i = 0; i < 5; i++) parts.push(paint(new THREE.CapsuleGeometry(0.05, 0.16, 2, 5), '#9ccf4a', { position: [0.2, 1.42 - i * 0.05, -0.08 + i * 0.04], rotation: [0.4, 0, 0.6] }));
  return mergeParts(parts);
}

function bushGeometry(): THREE.BufferGeometry {
  const rng = createRng(51);
  const parts: THREE.BufferGeometry[] = [];
  const blobs: Array<[number, number, number, number]> = [[0, 0.45, 0, 0.6], [0.45, 0.35, 0.15, 0.45], [-0.4, 0.32, -0.1, 0.42], [0.05, 0.7, -0.05, 0.4]];
  for (const [x, y, z, r] of blobs) parts.push(paint(new THREE.IcosahedronGeometry(r, 0), '#ffffff', { position: [x, y, z] }, 0.12, rng));
  return mergeParts(parts);
}

function flowerGeometry(petal: string): THREE.BufferGeometry {
  const rng = createRng(61);
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(new THREE.IcosahedronGeometry(0.32, 0), '#4f8f3a', { position: [0, 0.3, 0], scale: [1.2, 0.8, 1.2] }, 0.1, rng));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    parts.push(paint(new THREE.ConeGeometry(0.11, 0.12, 5), petal, { position: [Math.cos(a) * 0.28, 0.58, Math.sin(a) * 0.28], rotation: [Math.PI, 0, 0] }));
    parts.push(paint(new THREE.SphereGeometry(0.035, 4, 3), '#ffe066', { position: [Math.cos(a) * 0.28, 0.56, Math.sin(a) * 0.28] }));
  }
  return mergeParts(parts);
}

function rockGeometry(): THREE.BufferGeometry {
  const rng = createRng(71);
  return mergeParts([
    paint(new THREE.DodecahedronGeometry(0.5, 0), '#9d9789', { position: [0, 0.18, 0], scale: [1.2, 0.65, 1] }, 0.1, rng),
    paint(new THREE.DodecahedronGeometry(0.28, 0), '#8c8678', { position: [0.45, 0.1, 0.2], scale: [1, 0.7, 1] }, 0.1, rng),
  ]);
}

function grassGeometry(): THREE.BufferGeometry {
  const rng = createRng(81);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    parts.push(paint(new THREE.ConeGeometry(0.05, 0.42 + rng() * 0.2, 3), '#ffffff', { position: [Math.cos(a) * 0.07, 0.2, Math.sin(a) * 0.07], rotation: [Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3] }, 0.1, rng));
  }
  return mergeParts(parts);
}

function bambooGeometry(): THREE.BufferGeometry {
  const rng = createRng(91);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2;
    const r = rng() * 0.6;
    const h = 4 + rng() * 2.5;
    const tilt = (rng() - 0.5) * 0.18;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    for (let s = 0; s < 5; s++) {
      parts.push(paint(new THREE.CylinderGeometry(0.07, 0.08, h / 5, 6), s % 2 ? '#7fa848' : '#8db552', { position: [x + tilt * s * (h / 5), (s + 0.5) * (h / 5), z], rotation: [0, 0, -tilt] }));
    }
    for (let l = 0; l < 3; l++) {
      parts.push(paint(new THREE.BoxGeometry(0.12, 0.02, 0.9), '#6aa83e', { position: [x + tilt * h, h * (0.65 + l * 0.12), z], rotation: [0.5, rng() * 6.28, 0] }, 0.1, rng));
    }
  }
  return mergeParts(parts);
}

/** A distant volcano and ridges, the unmistakable skyline of the archipelago. */
function backdropGeometry(): THREE.BufferGeometry {
  const rng = createRng(101);
  const parts: THREE.BufferGeometry[] = [];
  const volcano = new THREE.CylinderGeometry(6, 42, 38, 12, 4, true);
  const p = volcano.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const jitter = y < 18 ? (rng() - 0.5) * 3 : 0;
    p.setX(i, p.getX(i) + jitter);
    p.setZ(i, p.getZ(i) + jitter);
  }
  const vg = volcano.toNonIndexed();
  volcano.dispose();
  vg.deleteAttribute('uv');
  const vp = vg.getAttribute('position');
  const colors = new Float32Array(vp.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < vp.count; i += 3) {
    const y = (vp.getY(i) + vp.getY(i + 1) + vp.getY(i + 2)) / 3;
    const t = (y + 19) / 38;
    c.set('#4f8a4a').lerp(new THREE.Color('#7d7062'), Math.min(1, Math.max(0, (t - 0.45) * 2.2)));
    c.offsetHSL(0, 0, (rng() - 0.5) * 0.05);
    for (let v = 0; v < 3; v++) colors.set([c.r, c.g, c.b], (i + v) * 3);
  }
  vg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  vg.translate(-70, 17, -238);
  parts.push(vg);
  parts.push(paint(new THREE.ConeGeometry(30, 22, 9), '#5a9450', { position: [85, 9, -232], scale: [1.6, 1, 1] }, 0.06, rng));
  parts.push(paint(new THREE.ConeGeometry(34, 18, 9), '#64a058', { position: [225, 7, -40], scale: [1, 1, 1.7] }, 0.06, rng));
  parts.push(paint(new THREE.ConeGeometry(30, 16, 8), '#5f9a52', { position: [-228, 6, 70], scale: [1, 1, 1.8] }, 0.06, rng));
  parts.push(paint(new THREE.ConeGeometry(40, 20, 9), '#5c9750', { position: [20, 8, 232], scale: [1.8, 1, 1] }, 0.06, rng));
  return mergeParts(parts);
}

function cloudGeometry(): THREE.BufferGeometry {
  const rng = createRng(111);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) parts.push(paint(new THREE.IcosahedronGeometry(2.2 + rng() * 1.6, 0), '#ffffff', { position: [i * 2.4 - 5, rng() * 1.2, (rng() - 0.5) * 2] }, 0.04, rng));
  return mergeParts(parts);
}

function teaBushGeometry(): THREE.BufferGeometry {
  const rng = createRng(121);
  return mergeParts([
    paint(new THREE.IcosahedronGeometry(0.55, 0), '#2f6f3a', { position: [0, 0.38, 0], scale: [1.5, 0.75, 1] }, 0.12, rng),
    paint(new THREE.IcosahedronGeometry(0.45, 0), '#3d8244', { position: [0.55, 0.4, 0.05], scale: [1.2, 0.7, 0.9] }, 0.12, rng),
    paint(new THREE.IcosahedronGeometry(0.42, 0), '#5a9e4c', { position: [-0.5, 0.45, -0.05], scale: [1.1, 0.6, 0.9] }, 0.12, rng),
  ]);
}

function cemaraGeometry(): THREE.BufferGeometry {
  const rng = createRng(131);
  return mergeParts([
    paint(new THREE.CylinderGeometry(0.14, 0.2, 2.2, 6), '#6b4a2e', { position: [0, 1.1, 0] }),
    paint(new THREE.ConeGeometry(1.5, 2.4, 7), '#24583a', { position: [0, 2.6, 0] }, 0.08, rng),
    paint(new THREE.ConeGeometry(1.15, 2.0, 7), '#2b6a43', { position: [0, 3.8, 0] }, 0.08, rng),
    paint(new THREE.ConeGeometry(0.75, 1.6, 7), '#347a4c', { position: [0, 4.9, 0] }, 0.08, rng),
  ]);
}

function canopyTreeGeometry(): THREE.BufferGeometry {
  const rng = createRng(141);
  const parts: THREE.BufferGeometry[] = [paint(new THREE.CylinderGeometry(0.3, 0.45, 4, 7), '#5c4029', { position: [0, 2, 0] }, 0.06, rng)];
  const blobs: Array<[number, number, number, number]> = [[0, 4.6, 0, 1.9], [1.3, 4.1, 0.4, 1.4], [-1.2, 4.2, -0.3, 1.5], [0.2, 5.4, -0.9, 1.3]];
  for (const [x, y, z, r] of blobs) parts.push(paint(new THREE.IcosahedronGeometry(r, 0), '#2f6a30', { position: [x, y, z] }, 0.14, rng));
  for (let i = 0; i < 3; i++) parts.push(paint(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 3), '#4f7a35', { position: [-0.8 + i * 0.8, 2.8, 0.9 - i * 0.6] }));
  return mergeParts(parts);
}

function fernGeometry(): THREE.BufferGeometry {
  const rng = createRng(151);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rng() * 0.3;
    const leaf = paint(new THREE.BoxGeometry(0.18, 0.02, 1.0), i % 2 ? '#3f8a3a' : '#57a04a', undefined, 0.1, rng);
    leaf.translate(0, 0, 0.5);
    const p = leaf.getAttribute('position');
    for (let v = 0; v < p.count; v++) p.setY(v, p.getY(v) - Math.pow(p.getZ(v), 2) * 0.35);
    leaf.rotateX(-0.6);
    leaf.rotateY(a);
    // Fronds grow from the ground (they used to start 0.35 m up, leaving the fern floating).
    leaf.translate(0, 0.06, 0);
    parts.push(leaf);
  }
  parts.push(paint(new THREE.IcosahedronGeometry(0.13, 0), '#35702f', { position: [0, 0.05, 0], scale: [1, 0.6, 1] }, 0.1, rng));
  return mergeParts(parts);
}

function fruitTreeGeometry(fruit: string): THREE.BufferGeometry {
  const rng = createRng(161 + fruit.length);
  const parts: THREE.BufferGeometry[] = [paint(new THREE.CylinderGeometry(0.22, 0.32, 2.2, 7), '#6a4a2e', { position: [0, 1.1, 0] }, 0.06, rng)];
  parts.push(paint(new THREE.IcosahedronGeometry(1.7, 1), '#3f7f34', { position: [0, 3.1, 0], scale: [1.1, 0.85, 1.1] }, 0.12, rng));
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2;
    const y = 2.4 + rng() * 1.4;
    const r = 1.55 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 3.1) / 1.6, 2)));
    parts.push(paint(new THREE.IcosahedronGeometry(0.13, 0), fruit, { position: [Math.cos(a) * r, y, Math.sin(a) * r] }));
  }
  return mergeParts(parts);
}

function salakClumpGeometry(): THREE.BufferGeometry {
  const rng = createRng(171);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const leaf = paint(new THREE.BoxGeometry(0.16, 0.03, 1.8), '#36622e', undefined, 0.1, rng);
    leaf.translate(0, 0, 0.9);
    leaf.rotateX(-0.9 + rng() * 0.2);
    leaf.rotateY(a);
    leaf.translate(0, 0.2, 0);
    parts.push(leaf);
  }
  for (let i = 0; i < 5; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.1, 0), '#6a3a22', { position: [(rng() - 0.5) * 0.3, 0.12, (rng() - 0.5) * 0.3] }));
  return mergeParts(parts);
}

interface Swaying {
  mesh: THREE.InstancedMesh;
  base: THREE.Matrix4[];
  phase: number[];
  amount: number;
}

export interface VegetationSet {
  group: THREE.Group;
  colliders: Collider[];
  /** Each outer region’s plants, so they can be skipped when the player is far away. */
  regionGroups: Map<string, { group: THREE.Group; x: number; z: number }>;
  update(time: number): void;
}

type Spot = { x: number; z: number };

export function buildVegetation(cache: AssetCache, density: number): VegetationSet {
  const rng = createRng(2026);
  const group = new THREE.Group();
  group.name = 'vegetation';
  const colliders: Collider[] = [];
  const swaying: Swaying[] = [];
  const mat = cache.lowPoly;
  const taken: Array<Spot & { r: number }> = [];

  const free = (x: number, z: number, r: number, margin: number): boolean => {
    if (Math.hypot(x, z) > 160) return false;
    if (isReservedForScenery(x, z, margin)) return false;
    if (Math.hypot(x - POND_BEFORE_V14.x, z - POND_BEFORE_V14.z) < POND_BEFORE_V14.radius + 1 + r) return false;
    if (Math.hypot(x - GATE_SIGN.x, z - GATE_SIGN.z) < 3) return false;
    return taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
  };

  const scatter = (count: number, minR: number, maxR: number, radius: number, margin: number, near?: Spot & { spread: number }): Spot[] => {
    const spots: Spot[] = [];
    let attempts = 0;
    while (spots.length < count && attempts < count * 40) {
      attempts++;
      let x: number;
      let z: number;
      if (near) {
        const a = rng() * Math.PI * 2;
        const d = Math.sqrt(rng()) * near.spread;
        x = near.x + Math.cos(a) * d;
        z = near.z + Math.sin(a) * d;
      } else {
        const a = rng() * Math.PI * 2;
        const d = randomRange(rng, minR, maxR);
        x = Math.cos(a) * d - 3;
        z = Math.sin(a) * d;
      }
      if (!free(x, z, radius, margin)) continue;
      spots.push({ x, z });
      if (radius > 0.3) taken.push({ x, z, r: radius });
    }
    return spots;
  };

  let parent: THREE.Group = group;
  const instanced = (key: string, build: () => THREE.BufferGeometry, spots: Spot[], opts: { scale: [number, number]; castShadow: boolean; colors?: string[]; collider?: number; sway?: number; foot?: number }): void => {
    // v1.1: keep interactive tree spots clear without changing where anything else grows.
    spots = spots.filter((p) => !NATURE_TREES.some((t) => Math.hypot(p.x - t.x, p.z - t.z) < DECOR_CLEARANCE) && !WEED_PATCHES.some((w) => Math.hypot(p.x - w.x, p.z - w.z) < DECOR_CLEARANCE));
    if (spots.length === 0) return;
    const mesh = new THREE.InstancedMesh(cache.geometry(key, build), mat, spots.length);
    mesh.name = key;
    mesh.castShadow = opts.castShadow;
    mesh.receiveShadow = true;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const color = new THREE.Color();
    const base: THREE.Matrix4[] = [];
    const phase: number[] = [];
    spots.forEach((spot, i) => {
      const scale = randomRange(rng, opts.scale[0], opts.scale[1]);
      q.setFromEuler(new THREE.Euler(0, rng() * Math.PI * 2, 0));
      // v1.4: a plant that would stand on the paddies or in the embung is not drawn, but its
      // random numbers are still drawn, so every other plant keeps its place and look.
      // v1.9: nor where the world keeps ground clear since (see clearings.ts).
      const gone = insideSawah(spot.x, spot.z, 1.2) || Math.hypot(spot.x - POND.x, spot.z - POND.z) < POND.radius + 0.8 || sceneryCleared(spot.x, spot.z, opts.castShadow) || (key === 'veg:grass' && villageGrassCleared(spot.x, spot.z));
      if (gone) m.makeScale(0, 0, 0);
      else m.compose(new THREE.Vector3(spot.x, groundUnder(spot.x, spot.z, (opts.foot ?? 0.2) * scale) - 0.05, spot.z), q, s.set(scale, scale, scale));
      mesh.setMatrixAt(i, m);
      base.push(m.clone());
      phase.push(rng() * Math.PI * 2);
      if (opts.colors) mesh.setColorAt(i, color.set(opts.colors[Math.floor(rng() * opts.colors.length)]!));
      if (opts.collider && !gone) colliders.push({ kind: 'circle', x: spot.x, z: spot.z, r: opts.collider * scale });
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (opts.sway) swaying.push({ mesh, base, phase, amount: opts.sway });
    parent.add(mesh);
  };

  // Palms frame the farm and line the pond.
  const palms = [
    ...scatter(Math.round(26 * density) + 6, 18, 48, 1.4, 1.5),
    ...scatter(Math.round(6 * density) + 2, 0, 0, 1.4, 1, { x: POND_BEFORE_V14.x, z: POND_BEFORE_V14.z, spread: POND_BEFORE_V14.radius + 4 }),
  ];
  instanced('veg:palm', palmGeometry, palms, { scale: [0.85, 1.2], castShadow: true, collider: 0.32, sway: 0.025 });

  const bananaGroves: Spot[] = [];
  for (const grove of [{ x: -20, z: -14 }, { x: -19, z: -1 }, { x: 13, z: -8 }]) {
    bananaGroves.push(...scatter(Math.round(6 * density) + 2, 0, 0, 1.1, 0.8, { ...grove, spread: 5 }));
  }
  instanced('veg:banana', bananaGeometry, bananaGroves, { scale: [0.85, 1.15], castShadow: true, collider: 0.3, sway: 0.035 });

  instanced('veg:bamboo', bambooGeometry, scatter(Math.round(9 * density) + 3, 30, 52, 1.6, 2), { scale: [0.9, 1.2], castShadow: true, collider: 0.7, sway: 0.015, foot: 0.35 });

  instanced('veg:bush', bushGeometry, scatter(Math.round(70 * density), 9, 60, 0.8, 0.3), {
    scale: [0.7, 1.4],
    castShadow: true,
    colors: ['#4c8f3a', '#3f7f34', '#5a9c44', '#6aa64b'],
    foot: 0.45,
  });

  // Hibiscus-like flowering shrubs; each petal colour is its own baked variant.
  const flowerSpots = scatter(Math.round(80 * density), 8, 50, 0.3, 0.1);
  const petals = ['#e8475f', '#f28c38', '#f2c94c', '#e86fb0', '#fff4e0'];
  petals.forEach((petal, i) => {
    instanced(`veg:flower:${petal}`, () => flowerGeometry(petal), flowerSpots.filter((_, j) => j % petals.length === i), { scale: [0.8, 1.3], castShadow: false });
  });

  instanced('veg:rock', rockGeometry, scatter(Math.round(26 * density) + 4, 10, 62, 0.7, 0.5), { scale: [0.6, 1.6], castShadow: true, collider: 0.45, foot: 0.6 });

  instanced('veg:grass', grassGeometry, scatter(Math.round(420 * density), 7, 66, 0, 0), {
    scale: [0.8, 1.5],
    castShadow: false,
    colors: ['#6fa845', '#5e9a3c', '#82b84f', '#93bf55'],
  });


  // ---- Outer regions: each has its own plants.
  const outer = REGION_AREAS.filter((r) => r.id !== 'tropical-lowland');
  const inRegion = (x: number, z: number): boolean => outer.some((r) => Math.hypot(x - r.cx, z - r.cz) < r.radius + 6);
  const regionGroups = new Map<string, { group: THREE.Group; x: number; z: number }>();
  for (const r of outer) {
    const regionGroup = new THREE.Group();
    regionGroup.name = `vegetation:${r.id}`;
    group.add(regionGroup);
    regionGroups.set(r.id, { group: regionGroup, x: r.cx, z: r.cz });
    parent = regionGroup;
    const around = { x: r.cx, z: r.cz, spread: r.radius - 1 };
    if (r.id === 'highland-plantation') {
      const rows: Spot[] = [];
      for (let z = r.cz - r.radius; z <= r.cz + r.radius; z += 2.3) {
        for (let x = r.cx - r.radius; x <= r.cx + r.radius; x += 1.7) {
          const jx = x + (rng() - 0.5) * 0.3;
          if (Math.hypot(jx - r.cx, z - r.cz) > r.radius - 2 || rng() > density) continue;
          if (free(jx, z, 0, 0.2)) rows.push({ x: jx, z });
        }
      }
      instanced('veg:tea', teaBushGeometry, rows, { scale: [0.9, 1.1], castShadow: true, foot: 0.4 });
      instanced('veg:cemara', cemaraGeometry, scatter(Math.round(24 * density) + 6, 0, 0, 1.4, 1, { ...around, spread: r.radius + 8 }), { scale: [0.9, 1.3], castShadow: true, collider: 0.35 });
    } else if (r.id === 'spice-garden') {
      instanced('veg:canopy', canopyTreeGeometry, scatter(Math.round(18 * density) + 6, 0, 0, 2.4, 1, around), { scale: [0.85, 1.25], castShadow: true, collider: 0.5, sway: 0.01, foot: 0.3 });
      instanced('veg:fern', fernGeometry, scatter(Math.round(70 * density), 0, 0, 0.5, 0.2, around), { scale: [0.8, 1.4], castShadow: false, foot: 0.3 });
    } else {
      instanced('veg:fruit-orange', () => fruitTreeGeometry('#f2a33a'), scatter(Math.round(12 * density) + 4, 0, 0, 2.2, 1, around), { scale: [0.85, 1.15], castShadow: true, collider: 0.4, sway: 0.012 });
      instanced('veg:fruit-red', () => fruitTreeGeometry('#d0302a'), scatter(Math.round(12 * density) + 4, 0, 0, 2.2, 1, around), { scale: [0.85, 1.15], castShadow: true, collider: 0.4, sway: 0.012 });
      instanced('veg:salak', salakClumpGeometry, scatter(Math.round(20 * density), 0, 0, 1.0, 0.5, around), { scale: [0.8, 1.2], castShadow: true, foot: 0.4 });
    }
  }

  parent = group;

  // ---- Hills between regions: sparse palms and big trees so the world never looks empty.
  const hillSpots = (count: number, radius: number): Spot[] => {
    const spots: Spot[] = [];
    let tries = 0;
    while (spots.length < count && tries < count * 50) {
      tries++;
      const a = rng() * Math.PI * 2;
      const d = 56 + rng() * 84;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (inRegion(x, z) || !free(x, z, radius, 1)) continue;
      spots.push({ x, z });
      taken.push({ x, z, r: radius });
    }
    return spots;
  };
  instanced('veg:hill-palm', palmGeometry, hillSpots(Math.round(40 * density) + 10, 1.4), { scale: [0.9, 1.3], castShadow: true, sway: 0.02 });
  instanced('veg:hill-canopy', canopyTreeGeometry, hillSpots(Math.round(26 * density) + 8, 2.4), { scale: [0.8, 1.2], castShadow: true, foot: 0.3 });

  const backdrop = new THREE.Mesh(cache.geometry('veg:backdrop', backdropGeometry), mat);
  backdrop.name = 'backdrop';
  group.add(backdrop);

  const cloudMat = cache.material('cloud', () => new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.35, fog: false }));
  const clouds: THREE.Mesh[] = [];
  const cloudGeo = cache.geometry('veg:cloud', cloudGeometry);
  for (let i = 0; i < 12; i++) {
    const cloud = new THREE.Mesh(cloudGeo, cloudMat);
    const a = (i / 12) * Math.PI * 2 + rng();
    const d = 150 + rng() * 90;
    cloud.position.set(Math.cos(a) * d, 55 + rng() * 22, Math.sin(a) * d);
    cloud.scale.setScalar(1 + rng() * 1.2);
    cloud.rotation.y = rng() * Math.PI;
    clouds.push(cloud);
    group.add(cloud);
  }

  const swayMatrix = new THREE.Matrix4();
  const rot = new THREE.Matrix4();
  return {
    group,
    colliders,
    regionGroups,
    update(time: number) {
      for (const s of swaying) {
        if (!s.mesh.parent?.visible) continue;
        for (let i = 0; i < s.base.length; i++) {
          const angle = Math.sin(time * 0.9 + s.phase[i]!) * s.amount;
          rot.makeRotationZ(angle);
          swayMatrix.multiplyMatrices(s.base[i]!, rot);
          s.mesh.setMatrixAt(i, swayMatrix);
        }
        s.mesh.instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i]!;
        c.position.x += Math.sin(i) * 0.002 + 0.004;
        if (c.position.x > 260) c.position.x = -260;
      }
    },
  };
}
