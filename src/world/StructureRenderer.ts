import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { getStructure } from '../config/structures';
import type { PlacedStructure } from '../game/state';
import { centreOf, footprint, type Rotation } from '../structures/placement';
import type { Collider } from './colliders';
import { animalGeometry, lightAnchor, structureGeometry } from './structureModels';
import { groundUnderRect, terrainHeight } from './terrain';
import { freeze } from '../rendering/adaptiveResolution';
import { glowTexture } from '../rendering/glowTexture';
import { LIGHT_BUDGET, TorchLights, type LightSource } from './torchLights';

/** Radius of the soft pool of light a flame throws on the ground. */
const POOL_RADIUS = 3;
/** How bright that pool is at full night; a flame with a real light keeps only part of it. */
const POOL_GLOW = 0.9;
const HALO_SIZE = 1.5;

interface NightLight {
  source: LightSource;
  halo: THREE.Sprite;
  pool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

interface View {
  key: string;
  root: THREE.Group;
  animals: Array<{ mesh: THREE.Mesh; target: THREE.Vector2; wait: number }>;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  light: NightLight | null;
}

/** Draws placed structures, their animals, their light at night and the placement preview. */
export class StructureRenderer {
  readonly group = new THREE.Group();
  /** Real lights for the torches and lanterns nearest the farmer. */
  readonly lights: TorchLights;
  /** Flame halos and pools of light on the ground; drawn only at night, never picked. */
  private readonly nightGlow = new THREE.Group();
  private readonly haloMat: THREE.SpriteMaterial;
  private sources: LightSource[] = [];
  /** Lights that belong to the world rather than to a placed structure (v1.13: the village's lamps). */
  private fixed: NightLight[] = [];
  private readonly views = new Map<string, View>();
  private readonly cache: AssetCache;
  private readonly glowMat: THREE.MeshStandardMaterial;
  private ghost: THREE.Group | null = null;
  private ghostKind = '';
  private readonly ghostOk: THREE.MeshBasicMaterial;
  private readonly ghostBad: THREE.MeshBasicMaterial;
  private colliderList: Collider[] = [];

  constructor(cache: AssetCache, lightBudget: number = LIGHT_BUDGET.high) {
    this.cache = cache;
    this.group.name = 'structures';
    this.lights = new TorchLights(lightBudget);
    this.nightGlow.name = 'night-glow';
    this.nightGlow.visible = false;
    this.group.add(this.lights.group, this.nightGlow);
    this.haloMat = cache.material('flame-halo', () => new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffb766', transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    this.glowMat = cache.material('glow', () => new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb347', emissiveIntensity: 0.3, flatShading: true }));
    this.ghostOk = cache.material('ghost-ok', () => new THREE.MeshBasicMaterial({ color: '#7fdc6a', transparent: true, opacity: 0.55, depthWrite: false }));
    this.ghostBad = cache.material('ghost-bad', () => new THREE.MeshBasicMaterial({ color: '#e8604a', transparent: true, opacity: 0.55, depthWrite: false }));
  }

  get colliders(): readonly Collider[] {
    return this.colliderList;
  }

  /** The glowing material of flames and lamps, brighter at night (shared with the village's lamps). */
  get glowMaterial(): THREE.Material {
    return this.glowMat;
  }

  /**
   * Lights that stand in the world (v1.13: the village's street lamps and gapura lanterns). They
   * glow and share the pool of real lights with the torches: the nearest flames get one.
   */
  setFixedLights(lights: readonly LightSource[]): void {
    for (const l of this.fixed) this.removeGlow(l);
    // A street lamp hangs higher than a torch's flame: its pool of light spreads wider.
    this.fixed = lights.map((s) => this.glowAt(s, 1.35));
    this.refreshSources();
  }

  private refreshSources(): void {
    this.sources = [...this.fixed.map((l) => l.source), ...[...this.views.values()].flatMap((v) => (v.light ? [v.light.source] : []))];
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
      if (existing) this.removeView(existing);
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
      const light = this.nightLight(s.id, s.kind, root);
      this.views.set(s.id, { key, root, animals, bounds: { minX: -def.w / 2 + 0.4, maxX: def.w / 2 - 0.4, minZ: -def.d / 2 + 0.6, maxZ: def.d / 2 - 0.4 }, light });
    }
    for (const [id, v] of this.views) {
      if (seen.has(id)) continue;
      this.removeView(v);
      this.views.delete(id);
    }
    this.refreshSources();
    this.colliderList = structures
      .filter((s) => !getStructure(s.kind)?.walkable)
      .map((s) => {
        const r = footprint(getStructure(s.kind)!, s.gx, s.gz, s.rot);
        return { kind: 'box' as const, minX: r.minX + 0.1, maxX: r.maxX - 0.1, minZ: r.minZ + 0.1, maxZ: r.maxZ - 0.1 };
      });
  }

  private removeView(v: View): void {
    this.group.remove(v.root);
    if (v.light) this.removeGlow(v.light);
  }

  private removeGlow(light: NightLight): void {
    this.nightGlow.remove(light.halo, light.pool);
    light.pool.geometry.dispose();
    light.pool.material.dispose();
  }

  /** The flame's halo and its pool of light on the ground, for a structure that gives light. */
  private nightLight(id: string, kind: string, root: THREE.Object3D): NightLight | null {
    const anchor = lightAnchor(kind);
    if (!anchor) return null;
    const at = new THREE.Vector3(anchor.x, anchor.y, anchor.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), root.rotation.y).add(root.position);
    return this.glowAt({ id, x: at.x, y: at.y, z: at.z, flicker: anchor.flicker }, 1);
  }

  /** A halo round a flame and its pool of light on the ground (`spread` scales the pool). */
  private glowAt(source: LightSource, spread: number): NightLight {
    const at = new THREE.Vector3(source.x, source.y, source.z);
    const halo = new THREE.Sprite(this.haloMat);
    halo.position.copy(at);
    halo.scale.setScalar(HALO_SIZE * (source.flicker > 0.5 ? 1 : 0.8));
    // A disc that follows the ground under the flame, so it lies flat on slopes too.
    const geo = new THREE.RingGeometry(0, POOL_RADIUS * spread, 24, 4);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setY(i, terrainHeight(at.x + pos.getX(i), at.z + pos.getZ(i)) + 0.06);
    geo.computeBoundingSphere();
    const mat = new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: '#ffab55',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const pool = new THREE.Mesh(geo, mat);
    pool.position.set(at.x, 0, at.z);
    pool.renderOrder = 1;
    this.nightGlow.add(halo, pool);
    freeze(halo);
    freeze(pool);
    return { source, halo, pool };
  }

  /** Torches and lanterns that light their surroundings at night (world positions of the flames). */
  get lightSources(): readonly LightSource[] {
    return this.sources;
  }

  private poolGlow(light: NightLight, night: number): void {
    light.pool.material.opacity = night * POOL_GLOW * (1 - 0.6 * this.lights.level(light.source.id));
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

  /** Animals potter about; torches and lanterns glow and light their surroundings by night. */
  update(dt: number, time: number, night: number, viewer: { x: number; z: number }): void {
    this.glowMat.emissiveIntensity = 0.3 + night * 2.2;
    this.lights.update(dt, this.sources, viewer, night, time);
    this.nightGlow.visible = night > 0.01 && this.sources.length > 0;
    if (this.nightGlow.visible) {
      this.haloMat.opacity = night * 0.85;
      // Nearby flames have a real light on the ground already; the pool makes up the rest.
      for (const v of this.views.values()) if (v.light) this.poolGlow(v.light, night);
      for (const l of this.fixed) this.poolGlow(l, night);
    }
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
