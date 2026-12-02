import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { NATURE_TREES, WEED_PATCHES, type TreeSpeciesId, type WeedSpeciesId } from '../config/nature';
import { weedStatus } from '../nature/weeds';
import { createRng } from '../core/rng';
import type { GameState } from '../game/state';
import { treeStatus } from '../nature/trees';
import { mergeParts, paint } from '../rendering/geometry';
import type { Collider } from './colliders';
import { groundUnder } from './terrain';

/** Interactive trees (v1.1): standing tree, stump, and wood waiting at the stump. */

function treeGeometry(species: TreeSpeciesId): THREE.BufferGeometry {
  const rng = createRng(species.length * 733);
  const parts: THREE.BufferGeometry[] = [];
  switch (species) {
    case 'sengon':
      // Tall, pale, straight trunk with a light, open crown.
      parts.push(paint(new THREE.CylinderGeometry(0.18, 0.28, 5.2, 7), '#d4c4a0', { position: [0, 2.6, 0] }, 0.05, rng));
      for (const [x, y, z, r] of [[0, 5.6, 0, 1.5], [1.1, 5.1, 0.4, 1.0], [-1.0, 5.2, -0.3, 1.1], [0.2, 6.3, 0.5, 0.9]] as const) parts.push(paint(new THREE.IcosahedronGeometry(r, 0), '#8cc152', { position: [x, y, z], scale: [1.2, 0.6, 1.2] }, 0.12, rng));
      break;
    case 'jati':
      // Sturdy trunk and a broad, dark crown of big leaves.
      parts.push(paint(new THREE.CylinderGeometry(0.3, 0.42, 3.6, 7), '#7a5a3a', { position: [0, 1.8, 0] }, 0.06, rng));
      for (const [x, y, z, r] of [[0, 4.4, 0, 1.9], [1.4, 3.9, 0.3, 1.3], [-1.3, 4.0, -0.4, 1.4], [0.3, 5.2, -0.6, 1.2]] as const) parts.push(paint(new THREE.IcosahedronGeometry(r, 0), '#5d8a3a', { position: [x, y, z] }, 0.14, rng));
      break;
    case 'tusam':
      // A highland pine: tall trunk, stacked cones.
      parts.push(paint(new THREE.CylinderGeometry(0.2, 0.3, 4.4, 7), '#6b4a2e', { position: [0, 2.2, 0] }));
      parts.push(paint(new THREE.ConeGeometry(1.8, 2.6, 8), '#2f6040', { position: [0, 3.6, 0] }, 0.08, rng));
      parts.push(paint(new THREE.ConeGeometry(1.4, 2.2, 8), '#356b48', { position: [0, 4.9, 0] }, 0.08, rng));
      parts.push(paint(new THREE.ConeGeometry(0.9, 1.8, 8), '#3d7650', { position: [0, 6.0, 0] }, 0.08, rng));
      break;
    case 'beringin':
      // An old banyan with hanging aerial roots and a ring of offerings at its foot.
      parts.push(paint(new THREE.CylinderGeometry(0.9, 1.3, 4.5, 9), '#6a4e34', { position: [0, 2.25, 0] }, 0.08, rng));
      parts.push(paint(new THREE.IcosahedronGeometry(3.4, 1), '#2f6a30', { position: [0, 6.0, 0], scale: [1.35, 0.75, 1.35] }, 0.12, rng));
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        parts.push(paint(new THREE.CylinderGeometry(0.04, 0.05, 3.8, 3), '#7a5e3e', { position: [Math.cos(a) * 2.2, 3.0, Math.sin(a) * 2.2] }));
      }
      parts.push(paint(new THREE.TorusGeometry(1.6, 0.12, 4, 14), '#b5aea0', { position: [0, 0.1, 0], rotation: [Math.PI / 2, 0, 0] }));
      break;
  }
  return mergeParts(parts);
}

function stumpGeometry(species: TreeSpeciesId): THREE.BufferGeometry {
  const rng = createRng(species.length * 91);
  const r = species === 'jati' ? 0.42 : species === 'tusam' ? 0.3 : 0.28;
  return mergeParts([
    paint(new THREE.CylinderGeometry(r, r * 1.15, 0.45, 7), '#7a5a3a', { position: [0, 0.22, 0] }, 0.06, rng),
    paint(new THREE.CylinderGeometry(r * 0.85, r * 0.85, 0.03, 7), '#e2c79a', { position: [0, 0.46, 0] }),
    paint(new THREE.ConeGeometry(0.08, 0.25, 4), '#6aa83e', { position: [r + 0.15, 0.12, 0.1] }),
  ]);
}

function logsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spots: Array<[number, number, number]> = [[0, 0.14, 0], [0.32, 0.14, 0.02], [0.16, 0.4, 0.01]];
  for (const [x, y, z] of spots) {
    parts.push(paint(new THREE.CylinderGeometry(0.14, 0.14, 1.1, 7), '#9a6b3c', { position: [x, y, z], rotation: [0, 0, Math.PI / 2] }));
    parts.push(paint(new THREE.CircleGeometry(0.12, 7), '#e2c79a', { position: [x + 0.56, y, z], rotation: [0, Math.PI / 2, 0] }));
  }
  return mergeParts(parts);
}

function weedGeometry(species: WeedSpeciesId): THREE.BufferGeometry {
  const rng = createRng(species.length * 557);
  const parts: THREE.BufferGeometry[] = [];
  if (species === 'alang-alang') {
    // Tall, pale blades with fluffy white seed heads: clearly not lawn grass.
    for (let i = 0; i < 16; i++) {
      const a = rng() * Math.PI * 2;
      const r = rng() * 0.55;
      const h = 0.9 + rng() * 0.5;
      const blade = paint(new THREE.ConeGeometry(0.04, h, 3), i % 3 ? '#9fb86a' : '#b9c97e', { position: [Math.cos(a) * r, h / 2, Math.sin(a) * r], rotation: [(rng() - 0.5) * 0.4, 0, (rng() - 0.5) * 0.4] }, 0.08, rng);
      parts.push(blade);
      if (i % 3 === 0) parts.push(paint(new THREE.CapsuleGeometry(0.05, 0.22, 2, 5), '#f4f1e6', { position: [Math.cos(a) * r, h + 0.12, Math.sin(a) * r] }));
    }
  } else {
    // Low, tangled scrub with small yellow flowers.
    for (let i = 0; i < 5; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.38, 0), i % 2 ? '#5b8a3a' : '#6e9a44', { position: [(rng() - 0.5) * 0.9, 0.3 + rng() * 0.15, (rng() - 0.5) * 0.9], scale: [1.1, 0.75, 1.1] }, 0.14, rng));
    for (let i = 0; i < 9; i++) parts.push(paint(new THREE.IcosahedronGeometry(0.06, 0), '#f2c94c', { position: [(rng() - 0.5) * 1.0, 0.5 + rng() * 0.2, (rng() - 0.5) * 1.0] }));
    for (let i = 0; i < 5; i++) parts.push(paint(new THREE.CylinderGeometry(0.015, 0.02, 0.7, 3), '#6a5a3a', { position: [(rng() - 0.5) * 0.8, 0.35, (rng() - 0.5) * 0.8], rotation: [(rng() - 0.5) * 1.2, 0, (rng() - 0.5) * 1.2] }));
  }
  return mergeParts(parts);
}

interface TreeView {
  root: THREE.Group;
  tree: THREE.Mesh;
  stump: THREE.Mesh;
  logs: THREE.Mesh;
  shake: number;
}

export class NatureRenderer {
  readonly group = new THREE.Group();
  private readonly views = new Map<string, TreeView>();
  private readonly weeds = new Map<string, THREE.Group>();
  private colliderList: Collider[] = [];
  private key = '';

  constructor(cache: AssetCache) {
    this.group.name = 'nature';
    const logsGeo = cache.geometry('nature:logs', logsGeometry);
    for (const t of NATURE_TREES) {
      const root = new THREE.Group();
      root.position.set(t.x, groundUnder(t.x, t.z, 0.35), t.z);
      root.rotation.y = createRng(t.id.length * 17 + Math.round(t.x))() * Math.PI * 2;
      root.userData.targetId = `tree:${t.id}`;
      const tree = new THREE.Mesh(cache.geometry(`nature:tree:${t.species}`, () => treeGeometry(t.species)), cache.lowPoly);
      const stump = new THREE.Mesh(cache.geometry(`nature:stump:${t.species}`, () => stumpGeometry(t.species)), cache.lowPoly);
      const logs = new THREE.Mesh(logsGeo, cache.lowPoly);
      logs.position.set(0.7, 0, 0.5);
      for (const m of [tree, stump, logs]) {
        m.castShadow = true;
        m.receiveShadow = true;
        root.add(m);
      }
      stump.visible = false;
      logs.visible = false;
      this.group.add(root);
      this.views.set(t.id, { root, tree, stump, logs, shake: 0 });
    }
    for (const w of WEED_PATCHES) {
      const root = new THREE.Group();
      root.position.set(w.x, groundUnder(w.x, w.z, 0.6), w.z);
      root.rotation.y = createRng(w.id.length * 29 + Math.round(w.z))() * Math.PI * 2;
      root.userData.targetId = `weed:${w.id}`;
      const mesh = new THREE.Mesh(cache.geometry(`nature:weed:${w.species}`, () => weedGeometry(w.species)), cache.lowPoly);
      mesh.castShadow = true;
      root.add(mesh);
      this.group.add(root);
      this.weeds.set(w.id, root);
    }
  }

  get pickables(): THREE.Object3D[] {
    return [...this.views.values()].map((v) => v.root).concat([...this.weeds.values()]);
  }

  get colliders(): readonly Collider[] {
    return this.colliderList;
  }

  /** Shows each tree as standing, a stump, or wood by the stump; rebuilds colliders on change. */
  sync(state: GameState, now: number): boolean {
    const parts: string[] = [];
    const colliders: Collider[] = [];
    for (const t of NATURE_TREES) {
      const view = this.views.get(t.id)!;
      const s = treeStatus(state, t.id, now);
      const standing = s.kind === 'standing' || s.kind === 'protected';
      view.root.visible = s.kind !== 'absent';
      view.tree.visible = standing;
      view.stump.visible = s.kind === 'stump';
      view.logs.visible = s.kind === 'stump' && s.logs > 0;
      parts.push(`${t.id}:${s.kind}:${s.kind === 'stump' ? s.logs : ''}`);
      if (s.kind === 'absent') continue;
      colliders.push({ kind: 'circle', x: t.x, z: t.z, r: t.species === 'beringin' ? 1.3 : standing ? 0.45 : 0.35 });
    }
    for (const w of WEED_PATCHES) {
      const grown = weedStatus(state, w.id, now).kind === 'grown';
      this.weeds.get(w.id)!.visible = grown;
      parts.push(`${w.id}:${grown ? 'g' : 'c'}`);
    }
    const key = parts.join('|');
    if (key === this.key) return false;
    this.key = key;
    this.colliderList = colliders;
    return true;
  }

  /** A short shake when the axe lands. */
  hit(id: string): void {
    const v = this.views.get(id);
    if (v) v.shake = 1;
  }

  update(dt: number, time: number): void {
    for (const v of this.views.values()) {
      if (v.shake <= 0) continue;
      v.shake = Math.max(0, v.shake - dt * 2.5);
      v.tree.rotation.z = Math.sin(time * 40) * 0.05 * v.shake;
    }
  }
}
