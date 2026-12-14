import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { createLowPolyMaterial } from '../rendering/geometry';
import type { Collider } from './colliders';

/**
 * Walk-in buildings (v1.5): the barn, the mill, the sambal kitchen and the worker hut can be
 * entered like the farmhouse. Each is laid out in its own local frame (origin at the site's
 * centre on the ground, +z towards the front door) and turned into the world by one transform,
 * so the kitchen, which stands at an angle, needs no special cases.
 *
 * While the farmer is inside, the roof and the upper half of the walls fade out (and stop
 * pushing the camera in), as in the farmhouse. The furniture inside is drawn only while the
 * farmer is near, merged into one mesh per building, and casts no shadows.
 *
 * Every building stays inside the square around its site where nothing may be built (see
 * `structures/placement.ts`), so no building a player placed can be in the way (checked by
 * tests/unit/walkIn.test.ts).
 */

export type BuildingId = 'barn' | 'corn-mill' | 'sambal-kitchen' | 'worker-hut';

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Steps (a straight ramp along their noses) from the floor's front edge down to the ground. */
export interface Steps {
  x: number;
  halfW: number;
  topZ: number;
  bottomZ: number;
}

export interface WalkInLayout {
  /** Height of the floor above the building's base (0 for a building on the ground). */
  floorY: number;
  /** The floor: a raised platform or a slab. */
  platform: Rect;
  steps?: Steps;
  /** The room inside the walls (outer faces). */
  room: Rect;
  /** Height above the floor where the walls are cut: the upper part fades. */
  cutY: number;
}

/** A building's local frame: origin, base height and turn about the vertical axis. */
export class Frame {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly rotY: number;
  private readonly c: number;
  private readonly s: number;

  constructor(x: number, z: number, y: number, rotY: number) {
    this.x = x;
    this.z = z;
    this.y = y;
    this.rotY = rotY;
    this.c = Math.cos(rotY);
    this.s = Math.sin(rotY);
  }

  /** Local point to world (as `Object3D.rotation.y` turns it). */
  toWorld(lx: number, lz: number): { x: number; z: number } {
    return { x: this.x + lx * this.c + lz * this.s, z: this.z - lx * this.s + lz * this.c };
  }

  toLocal(x: number, z: number): { x: number; z: number } {
    const dx = x - this.x;
    const dz = z - this.z;
    return { x: dx * this.c - dz * this.s, z: dx * this.s + dz * this.c };
  }

  /** A world direction (facing angle) from a local one. */
  yaw(localYaw: number): number {
    return localYaw + this.rotY;
  }
}

export function inside(r: Rect, x: number, z: number, margin = 0): boolean {
  return x > r.minX - margin && x < r.maxX + margin && z > r.minZ - margin && z < r.maxZ + margin;
}

/** Colliders in local coordinates. Boxes become four segments when the frame is turned. */
export type LocalCollider =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'segment'; ax: number; az: number; bx: number; bz: number; r?: number }
  | { kind: 'box'; minX: number; maxX: number; minZ: number; maxZ: number };

export function toWorldColliders(frame: Frame, list: readonly LocalCollider[]): Collider[] {
  const out: Collider[] = [];
  const quarter = Math.abs(Math.sin(frame.rotY * 2)) < 1e-9;
  for (const c of list) {
    if (c.kind === 'circle') {
      const p = frame.toWorld(c.x, c.z);
      out.push({ kind: 'circle', x: p.x, z: p.z, r: c.r });
    } else if (c.kind === 'segment') {
      const a = frame.toWorld(c.ax, c.az);
      const b = frame.toWorld(c.bx, c.bz);
      out.push({ kind: 'segment', ax: a.x, az: a.z, bx: b.x, bz: b.z, r: c.r ?? 0.05 });
    } else if (quarter) {
      const a = frame.toWorld(c.minX, c.minZ);
      const b = frame.toWorld(c.maxX, c.maxZ);
      out.push({ kind: 'box', minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) });
    } else {
      const corners = [
        [c.minX, c.minZ],
        [c.maxX, c.minZ],
        [c.maxX, c.maxZ],
        [c.minX, c.maxZ],
      ] as const;
      for (let i = 0; i < 4; i++) {
        const a = frame.toWorld(corners[i]![0], corners[i]![1]);
        const b = frame.toWorld(corners[(i + 1) % 4]![0], corners[(i + 1) % 4]![1]);
        out.push({ kind: 'segment', ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 0.02 });
      }
    }
  }
  return out;
}

/** Height of the floor and steps at a local point, above the base, or null off them. */
export function localFloorAt(layout: WalkInLayout, lx: number, lz: number): number | null {
  const P = layout.platform;
  if (lx >= P.minX && lx <= P.maxX && lz >= P.minZ && lz <= P.maxZ) return layout.floorY;
  const s = layout.steps;
  if (s && Math.abs(lx - s.x) <= s.halfW && lz > s.topZ && lz <= s.bottomZ) return (layout.floorY * (s.bottomZ - lz)) / (s.bottomZ - s.topZ);
  return null;
}

/** What a building module provides. Geometry is in local coordinates. */
export interface WalkInDefinition {
  id: BuildingId;
  layout: WalkInLayout;
  /** Walls, floor, lower walls and everything seen from outside (the mesh players tap). */
  base: () => THREE.BufferGeometry;
  /** Upper walls and beams: fade while the farmer is inside. */
  upper: () => THREE.BufferGeometry;
  roof: () => THREE.BufferGeometry;
  /** Furniture and fittings inside (one mesh, drawn only nearby). */
  interior: () => THREE.BufferGeometry;
  colliders: () => LocalCollider[];
  /** Where, inside, the facility's panel is opened (the shelves, the machine...). */
  interiorTarget: { x: number; z: number; reach: number };
}

/** Seconds for the roof and upper walls to fade out or back in. */
const FADE_SECONDS = 0.3;
/** Furniture inside is drawn while the farmer is this close to the building. */
export const DETAIL_DISTANCE = 14;

export class WalkInBuilding {
  readonly id: BuildingId;
  readonly frame: Frame;
  readonly layout: WalkInLayout;
  readonly root = new THREE.Group();
  /** Everything seen from outside; the mesh tapped to select the building. */
  readonly exterior: THREE.Mesh;
  /** Furniture and contents inside. */
  readonly detail = new THREE.Group();
  /** The interior's own mesh, tapped from inside to open the panel. */
  readonly interior: THREE.Mesh;
  readonly definition: WalkInDefinition;
  private readonly fading: THREE.Mesh[];
  private readonly fadeMaterial: THREE.MeshStandardMaterial;
  private openness = 0;
  private target = 0;
  private occluderList: THREE.Object3D[];
  private readonly worldColliders: Collider[];
  /** A building not built yet (the sambal kitchen) can't be entered. */
  private enabledFlag = true;

  constructor(cache: AssetCache, def: WalkInDefinition, site: { x: number; z: number; rotY: number }, baseY: number) {
    this.id = def.id;
    this.definition = def;
    this.layout = def.layout;
    this.frame = new Frame(site.x, site.z, baseY, site.rotY);
    this.root.name = `building:${def.id}`;
    this.root.position.set(site.x, baseY, site.z);
    this.root.rotation.y = site.rotY;
    // Its own fading material, so fading one building's roof touches nothing else.
    this.fadeMaterial = cache.material(`lowpoly-fade:${def.id}`, () => {
      const m = createLowPolyMaterial();
      m.transparent = true;
      return m;
    });
    const mesh = (key: string, build: () => THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, shadows: boolean): THREE.Mesh => {
      const m = new THREE.Mesh(cache.geometry(key, build), material);
      m.castShadow = shadows;
      m.receiveShadow = true;
      m.name = key;
      parent.add(m);
      return m;
    };
    this.exterior = mesh(`building:${def.id}:base`, def.base, cache.lowPoly, this.root, true);
    this.exterior.userData.targetId = def.id;
    this.fading = [mesh(`building:${def.id}:upper`, def.upper, this.fadeMaterial, this.root, true), mesh(`building:${def.id}:roof`, def.roof, this.fadeMaterial, this.root, true)];
    for (const f of this.fading) f.userData.targetId = def.id;
    this.detail.name = `building:${def.id}:detail`;
    // Drawn once the farmer comes near (updateDetail).
    this.detail.visible = false;
    this.root.add(this.detail);
    this.interior = mesh(`building:${def.id}:interior`, def.interior, cache.lowPoly, this.detail, false);
    this.interior.userData.targetId = `interior:${def.id}`;
    this.occluderList = [this.exterior, ...this.fading];
    this.worldColliders = toWorldColliders(this.frame, def.colliders());
  }

  get enabled(): boolean {
    return this.enabledFlag;
  }

  /** Shows the building (built) or hides it (the kitchen's construction site shows instead). */
  setEnabled(enabled: boolean): void {
    if (enabled === this.enabledFlag) return;
    this.enabledFlag = enabled;
    this.exterior.visible = enabled;
    this.detail.visible = enabled && this.detailWanted;
    for (const f of this.fading) f.visible = enabled && this.fadeMaterial.opacity > 0.01;
    this.occluderList = enabled && this.target === 0 ? [this.exterior, ...this.fading] : [];
    if (!enabled) this.setOpen(false);
  }

  /** Solid parts in world coordinates. */
  get colliders(): readonly Collider[] {
    return this.worldColliders;
  }

  /** Walking height (world) of the floor and steps at a world point, or null off them. */
  floorAt(x: number, z: number): number | null {
    if (!this.enabledFlag) return null;
    const p = this.frame.toLocal(x, z);
    const h = localFloorAt(this.layout, p.x, p.z);
    return h === null ? null : this.frame.y + h;
  }

  /**
   * Whether the farmer counts as in the building (things inside can be used, things outside
   * can't): up on a raised floor, or inside the walls of a building on the ground.
   */
  contains(x: number, z: number): boolean {
    if (!this.enabledFlag) return false;
    const p = this.frame.toLocal(x, z);
    if (this.layout.floorY > 0.45) return inside(this.layout.platform, p.x, p.z);
    return inside(this.layout.room, p.x, p.z, -0.12);
  }

  /** The roof fades a little before the farmer is fully in: high on the steps, or in the doorway. */
  wantsOpen(x: number, z: number): boolean {
    if (!this.enabledFlag) return false;
    if (this.contains(x, z)) return true;
    const p = this.frame.toLocal(x, z);
    if (this.layout.floorY > 0.45) return (localFloorAt(this.layout, p.x, p.z) ?? 0) > this.layout.floorY * 0.55;
    return inside(this.layout.room, p.x, p.z, 0.3);
  }

  /**
   * Where the panel is opened from inside, in world coordinates. Its reach covers the whole
   * room, so inside, the panel opens wherever the farmer stands and whichever way they face.
   */
  interiorTargetWorld(): { x: number; z: number; reach: number } {
    const t = this.definition.interiorTarget;
    const R = this.layout.room;
    const corners = [[R.minX, R.minZ], [R.maxX, R.minZ], [R.minX, R.maxZ], [R.maxX, R.maxZ]] as const;
    const reach = Math.max(t.reach, ...corners.map(([x, z]) => Math.hypot(x - t.x, z - t.z)));
    return { ...this.frame.toWorld(t.x, t.z), reach };
  }

  /** Meshes the camera should not pass through right now (none while the farmer is inside). */
  get occluders(): readonly THREE.Object3D[] {
    return this.occluderList;
  }

  get isOpen(): boolean {
    return this.target === 1;
  }

  setOpen(open: boolean): void {
    this.target = open ? 1 : 0;
    if (open) this.occluderList = [];
  }

  private detailWanted = false;

  /** Draws the furniture only while the farmer is near. */
  updateDetail(x: number, z: number): void {
    const near = Math.hypot(x - this.frame.x, z - this.frame.z) < DETAIL_DISTANCE;
    if (near === this.detailWanted) return;
    this.detailWanted = near;
    this.detail.visible = near && this.enabledFlag;
  }

  update(dt: number): void {
    if (this.openness === this.target) return;
    const step = dt / FADE_SECONDS;
    this.openness = this.target > this.openness ? Math.min(this.target, this.openness + step) : Math.max(this.target, this.openness - step);
    const opacity = 1 - this.openness;
    this.fadeMaterial.opacity = opacity;
    this.fadeMaterial.depthWrite = opacity > 0.98;
    for (const m of this.fading) {
      m.visible = this.enabledFlag && opacity > 0.01;
      m.castShadow = opacity > 0.5;
    }
    if (this.openness === 0 && this.enabledFlag) this.occluderList = [this.exterior, ...this.fading];
  }
}
