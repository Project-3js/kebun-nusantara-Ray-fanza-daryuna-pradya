import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import type { RegionId } from '../config/crops';
import { DISCOVERIES, FORAGE_SPOTS, type DiscoverySpot } from '../config/exploration';
import { getItem } from '../config/items';
import { REGION_AREAS } from '../config/worldMap';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import { signPanel, signTexture } from '../rendering/signText';
import { getRegion } from '../config/regions';
import { sparkleGeometry, sparkleMaterial } from '../rendering/markers';
import { flowStrip, flowTexture } from '../rendering/water';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Collider } from './colliders';
import { groundUnder, terrainHeight } from './terrain';

/** Region gates, hidden discoveries and forage patches. */

const WOOD = '#8a5a34';
const WOOD_DARK = '#5e3b22';
const BAMBOO = '#c9ad6a';
const STONE = '#9a9486';

function gatePostsGeometry(): THREE.BufferGeometry {
  return mergeParts([
    paint(new THREE.CylinderGeometry(0.2, 0.24, 3.2, 6), WOOD_DARK, { position: [-3.9, 1.6, 0] }),
    paint(new THREE.CylinderGeometry(0.2, 0.24, 3.2, 6), WOOD_DARK, { position: [3.9, 1.6, 0] }),
    paint(new THREE.BoxGeometry(8.6, 0.26, 0.3), WOOD, { position: [0, 3.15, 0] }),
    paint(new THREE.BoxGeometry(3.9, 0.86, 0.1), '#f2e3bc', { position: [0, 2.58, 0.16] }),
    paint(new THREE.ConeGeometry(0.5, 0.4, 4), '#8c5a30', { position: [-3.9, 3.45, 0], rotation: [0, Math.PI / 4, 0] }),
    paint(new THREE.ConeGeometry(0.5, 0.4, 4), '#8c5a30', { position: [3.9, 3.45, 0], rotation: [0, Math.PI / 4, 0] }),
  ]);
}

function gatePanel(open: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const leaf: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) leaf.push(paint(new THREE.CylinderGeometry(0.07, 0.07, 2.0, 5), BAMBOO, { position: [side * (0.25 + i * 0.52), 1.05, 0] }));
    for (const y of [0.5, 1.6]) leaf.push(paint(new THREE.BoxGeometry(3.7, 0.08, 0.08), '#a8864f', { position: [side * 1.8, y, 0.05] }));
    const g = mergeParts(leaf);
    if (open) {
      // Swing each leaf on its hinge at the post.
      g.translate(-side * 3.8, 0, 0);
      g.rotateY(side * -1.35);
      g.translate(side * 3.8, 0, 0);
    }
    parts.push(g);
  }
  return mergeParts(parts);
}

function propGeometry(kind: DiscoverySpot['prop']): THREE.BufferGeometry {
  const rng = createRng(kind.length * 977);
  const parts: THREE.BufferGeometry[] = [];
  switch (kind) {
    case 'shrine':
      parts.push(paint(new THREE.CylinderGeometry(0.9, 1.4, 6, 8), '#6a4a2e', { position: [0, 3, -2.4] }, 0.08, rng));
      parts.push(paint(new THREE.IcosahedronGeometry(3.2, 1), '#2f6a30', { position: [0, 7.4, -2.4], scale: [1.3, 0.8, 1.2] }, 0.12, rng));
      for (let i = 0; i < 6; i++) parts.push(paint(new THREE.CylinderGeometry(0.05, 0.05, 4, 3), '#6a5030', { position: [-1.6 + i * 0.6, 4, -1.2] }));
      parts.push(paint(new THREE.BoxGeometry(1.2, 0.6, 0.9), STONE, { position: [0, 0.3, 0] }, 0.08, rng));
      parts.push(paint(new THREE.BoxGeometry(0.9, 0.6, 0.7), '#b5aea0', { position: [0, 0.9, 0] }));
      parts.push(paint(new THREE.ConeGeometry(0.8, 0.6, 4), '#8c5a30', { position: [0, 1.5, 0], rotation: [0, Math.PI / 4, 0] }));
      for (let i = 0; i < 5; i++) parts.push(paint(new THREE.SphereGeometry(0.08, 5, 4), i % 2 ? '#f2c94c' : '#e8475f', { position: [-0.3 + i * 0.15, 0.65, 0.48] }));
      break;
    case 'chest':
      parts.push(paint(new THREE.BoxGeometry(1.0, 0.55, 0.65), WOOD, { position: [0, 0.27, 0] }, 0.08, rng));
      parts.push(paint(new THREE.CylinderGeometry(0.33, 0.33, 1.0, 8, 1, false, 0, Math.PI), WOOD_DARK, { position: [0, 0.55, 0], rotation: [0, 0, Math.PI / 2] }));
      parts.push(paint(new THREE.BoxGeometry(0.16, 0.2, 0.06), '#d9a83a', { position: [0, 0.45, 0.34] }));
      for (let i = 0; i < 6; i++) parts.push(paint(new THREE.ConeGeometry(0.05, 0.9, 3), '#6a8f3a', { position: [-0.8 + i * 0.3, 0.4, -0.5 + (i % 2) * 0.2] }));
      break;
    case 'lookout':
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.08, 0.1, 1.6, 5), WOOD_DARK, { position: [sx * 0.8, 0.8, sz * 0.6] }));
      parts.push(paint(new THREE.BoxGeometry(1.9, 0.12, 1.5), WOOD, { position: [0, 1.6, 0] }));
      parts.push(paint(new THREE.BoxGeometry(1.9, 0.08, 0.08), WOOD_DARK, { position: [0, 2.2, 0.72] }));
      parts.push(paint(new THREE.ConeGeometry(1.5, 0.7, 4), '#8c5a30', { position: [0, 3.0, 0], rotation: [0, Math.PI / 4, 0] }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 5), WOOD_DARK, { position: [sx * 0.8, 2.15, sz * 0.6] }));
      break;
    case 'waterfall':
      // v1.9: a cliff with a stone lip the water pours over, boulders either side and a pool
      // below; the falling water itself is drawn apart (see waterfallWater) so it can flow.
      parts.push(paint(new THREE.DodecahedronGeometry(2.6, 0), '#8a8578', { position: [0, 2.4, -2.7], scale: [1.7, 1.5, 0.7] }, 0.1, rng));
      parts.push(paint(new THREE.DodecahedronGeometry(1.4, 0), '#7e796c', { position: [-1.75, 1.0, -0.7], scale: [1.0, 1.1, 0.9] }, 0.1, rng));
      parts.push(paint(new THREE.DodecahedronGeometry(1.3, 0), '#948f82', { position: [1.8, 0.8, -0.6], scale: [1.0, 1.0, 0.9] }, 0.1, rng));
      parts.push(paint(new THREE.BoxGeometry(1.6, 0.3, 1.3), '#77726a', { position: [0, 4.9, -1.25] }, 0.04, rng));
      for (let i = 0; i < 6; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.12, 0), '#4f8a3a', { position: [-0.7 + i * 0.28, 5.1, -1.7 + (i % 2) * 0.2], scale: [1.4, 0.6, 1.2] }));
      parts.push(paint(new THREE.CylinderGeometry(1.9, 1.9, 0.1, 14), '#4f9fc4', { position: [0, 0.07, 0.9] }));
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.05 + i * 0.15);
        parts.push(paint(new THREE.DodecahedronGeometry(0.28, 0), STONE, { position: [Math.cos(a) * 2.0, 0.12, 0.9 + Math.sin(a) * 2.0], scale: [1.2, 0.6, 1] }, 0.06, rng));
      }
      parts.push(paint(new THREE.BoxGeometry(0.6, 0.6, 0.6), STONE, { position: [2.9, 0.3, 1.6] }));
      parts.push(paint(new THREE.ConeGeometry(0.45, 0.4, 4), '#8c5a30', { position: [2.9, 0.8, 1.6], rotation: [0, Math.PI / 4, 0] }));
      break;
    case 'hut':
      parts.push(paint(new THREE.BoxGeometry(2.2, 1.6, 1.8), '#b59a6a', { position: [0, 0.8, 0] }, 0.08, rng));
      parts.push(paint(new THREE.ConeGeometry(1.8, 1.0, 4), '#7a5a3a', { position: [0, 2.1, 0], rotation: [0, Math.PI / 4, 0] }, 0.08, rng));
      parts.push(paint(new THREE.BoxGeometry(0.7, 1.1, 0.06), WOOD_DARK, { position: [0, 0.55, 0.92] }));
      for (let i = 0; i < 3; i++) parts.push(paint(new THREE.CylinderGeometry(0.28, 0.2, 0.4, 8), '#c9a35c', { position: [1.4, 0.2 + i * 0.05, -0.4 + i * 0.4] }));
      break;
    case 'rack':
      for (const sx of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.06, 0.07, 1.6, 5), BAMBOO, { position: [sx * 1.0, 0.8, 0] }));
      for (const y of [0.6, 1.0, 1.4]) {
        parts.push(paint(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 5), BAMBOO, { position: [0, y, 0], rotation: [0, 0, Math.PI / 2] }));
        for (let i = 0; i < 6; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.09, 0), i % 2 ? '#c2453a' : '#d8b27a', { position: [-0.8 + i * 0.32, y - 0.1, 0], scale: [1.6, 0.8, 1] }));
      }
      break;
    case 'well':
      parts.push(paint(new THREE.CylinderGeometry(0.9, 1.0, 0.7, 10, 1, true), STONE, { position: [0, 0.35, 0] }, 0.1, rng));
      parts.push(paint(new THREE.CircleGeometry(0.85, 10), '#3a5a3a', { position: [0, 0.45, 0], rotation: [-Math.PI / 2, 0, 0] }));
      for (let i = 0; i < 8; i++) parts.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 3), '#4f8a3a', { position: [Math.cos(i) * 0.95, 0.5, Math.sin(i) * 0.95], rotation: [0.4 * Math.sin(i), 0, 0.4 * Math.cos(i)] }));
      break;
    case 'old-tree':
      parts.push(paint(new THREE.CylinderGeometry(0.9, 1.4, 7, 8), '#5a3e26', { position: [0, 3.5, 0] }, 0.08, rng));
      parts.push(paint(new THREE.IcosahedronGeometry(3.6, 1), '#2e6b2f', { position: [0, 8.2, 0], scale: [1.2, 0.85, 1.2] }, 0.12, rng));
      for (let i = 0; i < 14; i++) {
        const a = rng() * Math.PI * 2;
        parts.push(paint(new THREE.IcosahedronGeometry(0.28, 0), '#a7a23a', { position: [Math.cos(a) * 3.6, 7 + rng() * 2.5, Math.sin(a) * 3.6] }));
      }
      for (let i = 0; i < 4; i++) parts.push(paint(new THREE.ConeGeometry(0.08, 0.5, 4), '#4f8a3a', { position: [1.6 + i * 0.3, 0.25, 1.2 - i * 0.2] }));
      break;
  }
  return mergeParts(parts);
}

/** Where the waterfall's water runs (local to the prop): over the lip, then down to the pool. */
const FALL = {
  lip: [new THREE.Vector3(0, 5.12, -2.0), new THREE.Vector3(0, 5.08, -0.88)],
  drop: [new THREE.Vector3(0, 5.04, -0.86), new THREE.Vector3(0, 0.12, 0.38)],
} as const;

/** The falling water: a sheet over the lip and down the cliff, its stripes sliding down. */
function waterfallSheet(): THREE.BufferGeometry {
  return mergeGeometries([flowStrip(FALL.lip[0], FALL.lip[1], 1.0), flowStrip(FALL.drop[0], FALL.drop[1], 1.1, true)])!;
}

/** White water where the fall lands in the pool. */
function waterfallFoam(): THREE.BufferGeometry {
  const rng = createRng(4242);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.26, 0), i % 3 ? '#f4fbff' : '#d6eef8', { position: [-0.6 + i * 0.2, 0.14, 0.38 + (rng() - 0.5) * 0.4], scale: [1.4, 0.55, 1.2] }, 0.08, rng));
  for (let i = 0; i < 5; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.07, 0), '#f4fbff', { position: [(rng() - 0.5) * 1.2, 0.35 + rng() * 0.4, 0.5 + rng() * 0.4] }));
  return mergeParts(parts);
}

function foragePatch(color: string, full: boolean): THREE.BufferGeometry {
  const rng = createRng(color.length * 31 + (full ? 1 : 0));
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.42, 0), '#4f8f3a', { position: [(rng() - 0.5) * 1.1, 0.28, (rng() - 0.5) * 1.1], scale: [1.2, 0.7, 1.2] }, 0.12, rng));
  if (full) for (let i = 0; i < 8; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.1, 0), color, { position: [(rng() - 0.5) * 1.3, 0.5 + rng() * 0.2, (rng() - 0.5) * 1.3] }));
  return mergeParts(parts);
}

export interface RegionPropSet {
  group: THREE.Group;
  /** Gate colliders keyed by region; only locked regions’ gates block the way. */
  gateColliders: Map<RegionId, Collider>;
  pickables: THREE.Object3D[];
  setUnlocked(regions: readonly RegionId[]): void;
  setDiscovered(ids: readonly string[]): void;
  setForageReady(id: string, ready: boolean): void;
  update(time: number): void;
}

export function buildRegionProps(cache: AssetCache): RegionPropSet {
  const group = new THREE.Group();
  group.name = 'region-props';
  const mat = cache.lowPoly;
  const pickables: THREE.Object3D[] = [];
  const gateColliders = new Map<RegionId, Collider>();
  const gateLeaves = new Map<RegionId, { closed: THREE.Mesh; open: THREE.Mesh }>();
  const discoverySparkles = new Map<string, THREE.Mesh>();
  const forageMeshes = new Map<string, { full: THREE.Mesh; empty: THREE.Mesh }>();

  for (const r of REGION_AREAS) {
    if (!r.gate) continue;
    const cx = (r.gate.ax + r.gate.bx) / 2;
    const cz = (r.gate.az + r.gate.bz) / 2;
    const root = new THREE.Group();
    // Both posts stand on the ground: take the lower of the two post spots.
    root.position.set(cx, Math.min(terrainHeight(r.gate.ax, r.gate.az), terrainHeight(r.gate.bx, r.gate.bz), terrainHeight(cx, cz)), cz);
    root.rotation.y = Math.atan2(r.gate.bz - r.gate.az, r.gate.bx - r.gate.ax) * -1;
    const posts = new THREE.Mesh(cache.geometry('gate:posts', gatePostsGeometry), mat);
    const closed = new THREE.Mesh(cache.geometry('gate:closed', () => gatePanel(false)), mat);
    const open = new THREE.Mesh(cache.geometry('gate:open', () => gatePanel(true)), mat);
    for (const m of [posts, closed, open]) {
      m.castShadow = true;
      m.userData.targetId = `gate:${r.id}`;
      root.add(m);
    }
    open.visible = false;
    // The region's name on the gate's board, readable from both sides.
    const text = signTexture({ title: getRegion(r.id)?.name ?? '', background: '#f2e3bc', ink: '#4a3220', width: 1024, height: 210 });
    if (text) {
      const sign = signPanel(text, 3.8, 0.78);
      sign.position.set(0, 2.58, 0.215);
      root.add(sign);
      const back = signPanel(text, 3.8, 0.78);
      back.position.set(0, 2.58, 0.105);
      back.rotation.y = Math.PI;
      root.add(back);
    }
    group.add(root);
    pickables.push(root);
    gateLeaves.set(r.id, { closed, open });
    gateColliders.set(r.id, { kind: 'segment', ax: r.gate.ax, az: r.gate.az, bx: r.gate.bx, bz: r.gate.bz, r: 0.25 });
  }

  const sparkleMat = cache.material('sparkle', sparkleMaterial);
  // v1.9: the waterfall's water flows (its own texture, slid along in update).
  const fallTex = flowTexture();
  const fallMat = cache.material('waterfall:water', () => new THREE.MeshStandardMaterial({ color: '#eaf7ff', map: fallTex, transparent: true, opacity: 0.9, roughness: 0.15, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
  const foams: THREE.Mesh[] = [];
  for (const d of DISCOVERIES) {
    const root = new THREE.Group();
    root.position.set(d.x, groundUnder(d.x, d.z, 1), d.z);
    root.rotation.y = createRng(d.id.length * 13)() * Math.PI * 2;
    if (d.prop === 'waterfall') {
      // v1.9: the cliff backs onto the hillside; the fall faces into the region.
      const area = REGION_AREAS.find((r) => r.id === d.region);
      if (area) root.rotation.y = Math.atan2(area.cx - d.x, area.cz - d.z);
    }
    const mesh = new THREE.Mesh(cache.geometry(`discovery:${d.prop}`, () => propGeometry(d.prop)), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.targetId = `discovery:${d.id}`;
    root.add(mesh);
    const sparkle = new THREE.Mesh(cache.geometry('marker:sparkle', sparkleGeometry), sparkleMat);
    sparkle.scale.setScalar(0.8);
    sparkle.position.y = 2.2;
    root.add(sparkle);
    discoverySparkles.set(d.id, sparkle);
    if (d.prop === 'waterfall') {
      const water = new THREE.Mesh(cache.geometry('waterfall:sheet', waterfallSheet), fallMat);
      water.renderOrder = 2;
      const foam = new THREE.Mesh(cache.geometry('waterfall:foam', waterfallFoam), mat);
      for (const m of [water, foam]) {
        m.userData.targetId = `discovery:${d.id}`;
        root.add(m);
      }
      foams.push(foam);
    }
    group.add(root);
    pickables.push(root);
  }

  for (const f of FORAGE_SPOTS) {
    const color = getItem(f.itemId)?.color ?? '#ffffff';
    const root = new THREE.Group();
    root.position.set(f.x, groundUnder(f.x, f.z, 0.8), f.z);
    const full = new THREE.Mesh(cache.geometry(`forage:${color}:full`, () => foragePatch(color, true)), mat);
    const empty = new THREE.Mesh(cache.geometry(`forage:${color}:empty`, () => foragePatch(color, false)), mat);
    for (const m of [full, empty]) {
      m.castShadow = true;
      m.userData.targetId = `forage:${f.id}`;
      root.add(m);
    }
    empty.visible = false;
    group.add(root);
    pickables.push(root);
    forageMeshes.set(f.id, { full, empty });
  }

  return {
    group,
    gateColliders,
    pickables,
    setUnlocked(regions) {
      for (const [id, leaves] of gateLeaves) {
        const open = regions.includes(id);
        leaves.open.visible = open;
        leaves.closed.visible = !open;
      }
    },
    setDiscovered(ids) {
      for (const [id, s] of discoverySparkles) s.visible = !ids.includes(id);
    },
    setForageReady(id, ready) {
      const m = forageMeshes.get(id);
      if (!m) return;
      m.full.visible = ready;
      m.empty.visible = !ready;
    },
    update(time) {
      fallTex.offset.y = (time * 2.4) % 1000;
      for (const f of foams) {
        const b = Math.sin(time * 9);
        f.scale.set(1 + 0.06 * Math.sin(time * 7), 1 + 0.3 * b, 1 + 0.06 * b);
      }
      for (const s of discoverySparkles.values()) {
        if (!s.visible) continue;
        s.rotation.y = time * 1.4;
        s.position.y = 2.2 + Math.sin(time * 2) * 0.15;
      }
    },
  };
}
