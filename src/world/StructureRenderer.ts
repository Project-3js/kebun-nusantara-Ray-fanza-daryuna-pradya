import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { getStructure } from '../config/structures';
import type { PlacedStructure } from '../game/state';
import { centreOf, footprint, type Rotation } from '../structures/placement';
import type { Collider } from './colliders';
import { animalGeometry, structureGeometry } from './structureModels';
import { groundUnderRect } from './terrain';
import { freeze } from '../rendering/adaptiveResolution';

interface View {
  key: string;
  root: THREE.Group;
  animals: Array<{ mesh: THREE.Mesh; target: THREE.Vector2; wait: number }>;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

/** Draws placed structures, their animals and the placement preview. */
export class StructureRenderer {
  readonly group = new THREE.Group();
  private readonly views = new Map<string, View>();
  private readonly cache: AssetCache;
  private readonly glowMat: THREE.MeshStandardMaterial;
  private ghost: THREE.Group | null = null;
  private ghostKind = '';
  private readonly ghostOk: THREE.MeshBasicMaterial;
  private readonly ghostBad: THREE.MeshBasicMaterial;
  private colliderList: Collider[] = [];

  constructor(cache: AssetCache) {
    this.cache = cache;
    this.group.name = 'structures';
    this.glowMat = cache.material('glow', () => new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb347', emissiveIntensity: 0.3, flatShading: true }));
    this.ghostOk = cache.material('ghost-ok', () => new THREE.MeshBasicMaterial({ color: '#7fdc6a', transparent: true, opacity: 0.55, depthWrite: false }));
    this.ghostBad = cache.material('ghost-bad', () => new THREE.MeshBasicMaterial({ color: '#e8604a', transparent: true, opacity: 0.55, depthWrite: false }));
  }

  get colliders(): readonly Collider[] {
    return this.colliderList;
  }

  get pickables(): THREE.Object3D[] {
    return [...this.views.values()].map((v) => v.root);
  }

  private models(kind: string): { body: THREE.BufferGeometry; glow: THREE.BufferGeometry | null } {
    const def = getStructure(kind)!;
    const parts = structureGeometry(kind, def.w, def.d);
    // Cache so repeated structures share geometry.
    const body = this.cache.geometry(`structure:${kind}:body`, () => parts.body);
    const glow = parts.glow ? this.cache.geometry(`structure:${kind}:glow`, () => parts.glow!) : null;
    return { body, glow };
  }

  private place(root: THREE.Object3D, kind: string, gx: number, gz: number, rot: Rotation): void {
    const def = getStructure(kind)!;
    const rect = footprint(def, gx, gz, rot);
    const c = centreOf(rect);
    // On the lowest ground under the footprint, so no corner hangs in the air on a slope.
    root.position.set(c.x, groundUnderRect(rect.minX, rect.maxX, rect.minZ, rect.maxZ), c.z);
    root.rotation.y = -rot * (Math.PI / 2);
  }

  /** Rebuilds views only for structures that changed. */
  sync(structures: readonly PlacedStructure[]): void {
    const seen = new Set<string>();
    for (const s of structures) {
      seen.add(s.id);
      const key = `${s.kind}|${s.gx}|${s.gz}|${s.rot}|${s.house?.animals.length ?? 0}`;
      const existing = this.views.get(s.id);
      if (existing && existing.key === key) continue;
      if (existing) this.group.remove(existing.root);
      const root = new THREE.Group();
      root.userData.targetId = `structure:${s.id}`;
      const { body, glow } = this.models(s.kind);
      const mesh = new THREE.Mesh(body, this.cache.lowPoly);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
      if (glow) root.add(new THREE.Mesh(glow, this.glowMat));
      this.place(root, s.kind, s.gx, s.gz, s.rot);
      const def = getStructure(s.kind)!;
      const animals: View['animals'] = [];
      if (def.animal && s.house) {
        const geo = this.cache.geometry(`animal:${def.animal}`, () => animalGeometry(def.animal!));
        for (let i = 0; i < Math.min(8, s.house.animals.length); i++) {
          const a = new THREE.Mesh(geo, this.cache.lowPoly);
          a.castShadow = true;
          a.position.set((i % 3) * 0.5 - 0.5, 0, Math.floor(i / 3) * 0.5);
          root.add(a);
          animals.push({ mesh: a, target: new THREE.Vector2(a.position.x, a.position.z), wait: i * 0.4 });
        }
      }
      this.group.add(root);
      freeze(root);
      this.views.set(s.id, { key, root, animals, bounds: { minX: -def.w / 2 + 0.4, maxX: def.w / 2 - 0.4, minZ: -def.d / 2 + 0.6, maxZ: def.d / 2 - 0.4 } });
    }
    for (const [id, v] of this.views) {
      if (seen.has(id)) continue;
      this.group.remove(v.root);
      this.views.delete(id);
    }
    this.colliderList = structures
      .filter((s) => !getStructure(s.kind)?.walkable)
      .map((s) => {
        const r = footprint(getStructure(s.kind)!, s.gx, s.gz, s.rot);
        return { kind: 'box' as const, minX: r.minX + 0.1, maxX: r.maxX - 0.1, minZ: r.minZ + 0.1, maxZ: r.maxZ - 0.1 };
      });
  }

  /** Shows (or hides) the placement preview, tinted by validity. */
  setGhost(ghost: { kind: string; gx: number; gz: number; rot: Rotation; valid: boolean } | null): void {
    if (!ghost) {
      if (this.ghost) this.group.remove(this.ghost);
      this.ghost = null;
      this.ghostKind = '';
      return;
    }
    if (ghost.kind !== this.ghostKind) {
      if (this.ghost) this.group.remove(this.ghost);
      const def = getStructure(ghost.kind)!;
      const g = new THREE.Group();
      const { body } = this.models(ghost.kind);
      g.add(new THREE.Mesh(body, this.ghostOk));
      const pad = new THREE.Mesh(new THREE.BoxGeometry(def.w, 0.04, def.d), this.ghostOk);
      pad.position.y = 0.03;
      g.add(pad);
      this.ghost = g;
      this.ghostKind = ghost.kind;
      this.group.add(g);
    }
    const g = this.ghost!;
    const mat = ghost.valid ? this.ghostOk : this.ghostBad;
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) o.material = mat;
    });
    this.place(g, ghost.kind, ghost.gx, ghost.gz, ghost.rot);
    g.position.y += 0.05;
  }

  /** Animals potter about; lanterns glow by night. */
  update(dt: number, time: number, night: number): void {
    this.glowMat.emissiveIntensity = 0.3 + night * 2.2;
    for (const v of this.views.values()) {
      for (const a of v.animals) {
        const p = a.mesh.position;
        const dx = a.target.x - p.x;
        const dz = a.target.y - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.05) {
          a.wait -= dt;
          if (a.wait <= 0) {
            a.target.set(v.bounds.minX + Math.random() * (v.bounds.maxX - v.bounds.minX), v.bounds.minZ + Math.random() * (v.bounds.maxZ - v.bounds.minZ));
            a.wait = 1 + Math.random() * 3;
          }
          p.y = Math.abs(Math.sin(time * 3 + p.x)) * 0.02;
          continue;
        }
        const step = Math.min(d, dt * 0.6);
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
        p.y = Math.abs(Math.sin(time * 12 + p.x * 3)) * 0.04;
        a.mesh.rotation.y = Math.atan2(dx, dz);
      }
    }
  }
}
