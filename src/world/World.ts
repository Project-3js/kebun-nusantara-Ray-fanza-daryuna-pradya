import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import type { RegionId } from '../config/crops';
import type { Collider, Point2 } from './colliders';
import { buildFacilities, type FacilitySet } from './facilities';
import { COMPOST_BIN_POS, SEED_CRATE_POS, WELL } from './layout';
import type { WellBucket } from './well';
import { NpcManager } from './npcs';
import { buildRegionProps, type RegionPropSet } from './regionProps';
import { Sawah } from './sawah';
import { buildStructures } from './structures';
import { Farmhouse, farmhouseColliders, farmhouseFloorAt } from './farmhouse';
import { capingGeometry } from '../player/characterModel';
import { buildTerrain, buildWater, terrainHeight } from './terrain';
import { buildVegetation, type VegetationSet } from './vegetation';
import { constrainToWorld } from './walkable';
import { freeze } from '../rendering/adaptiveResolution';
import type { WalkInBuilding } from './walkIn';
import { buildWarung, warungColliders, warungPlayerColliders } from './warung';

export interface PropTarget {
  id: 'seed-crate' | 'compost-bin' | 'well';
  x: number;
  z: number;
  mesh: THREE.Object3D;
}

/** The world: terrain, water, buildings, regions, vegetation, villagers and colliders. */
export class World {
  readonly root = new THREE.Group();
  /** The walk-in farmhouse (v1.1). */
  readonly farmhouse: Farmhouse;
  private readonly fixedOccluders: THREE.Object3D[];
  private occluderCache: { from: ReadonlyArray<readonly THREE.Object3D[]>; list: THREE.Object3D[] } | null = null;
  /** The buildings the farmer can walk into besides the farmhouse (v1.5). */
  readonly buildings: readonly WalkInBuilding[];
  readonly props: PropTarget[];
  /** The well's bucket, which goes down for water when the can is filled. */
  readonly wellBucket: WellBucket;
  readonly facilities: FacilitySet;
  readonly regionProps: RegionPropSet;
  readonly npcs: NpcManager;
  /** The rice paddies' terraces, dikes, pipe and ducks (v1.4). */
  readonly sawah: Sawah;
  private readonly vegetation: VegetationSet;
  private readonly water: THREE.Mesh;
  private readonly terrain: THREE.Mesh;
  private readonly staticColliders: Collider[];
  /** The same for villagers: the market's counter instead of the whole stall (v1.6). */
  private readonly staticNpcColliders: Collider[];
  private active: Collider[];
  private activeNpc: Collider[];
  /** Warung Mbok Ijah (v1.6). */
  readonly warung: THREE.Mesh;
  private unlockedKey = '';
  private gateColliders: Collider[] = [];
  private readonly dynamic = new Map<string, readonly Collider[]>();

  constructor(cache: AssetCache, foliageDensity: number) {
    this.root.name = 'world';
    const terrain = buildTerrain();
    this.terrain = terrain;
    this.water = buildWater();
    const structures = buildStructures(cache);
    this.facilities = buildFacilities(cache);
    // Before the villagers, who stand on floors through heightAt.
    this.buildings = this.facilities.buildings;
    this.regionProps = buildRegionProps(cache);
    this.vegetation = buildVegetation(cache, foliageDensity);
    this.npcs = new NpcManager(cache, (x, z) => this.heightAt(x, z));
    this.farmhouse = new Farmhouse(cache, capingGeometry);
    this.sawah = new Sawah(cache);
    this.warung = buildWarung(cache);
    this.root.add(terrain, this.water, structures.group, this.farmhouse.group, this.facilities.group, this.regionProps.group, this.vegetation.group, this.npcs.group, this.sawah.group, this.warung);
    // The sambal kitchen's walls only stand once it is built (setExtraColliders, 'kitchen').
    const fixedBuildings = this.buildings.filter((b) => b.id !== 'sambal-kitchen');
    const shared = [...structures.colliders, ...farmhouseColliders(), ...fixedBuildings.flatMap((b) => b.colliders), ...this.vegetation.colliders];
    this.staticColliders = [...shared, ...this.facilities.colliders, ...warungPlayerColliders()];
    this.staticNpcColliders = [...shared, ...this.facilities.npcColliders, ...warungColliders()];
    this.gateColliders = [...this.regionProps.gateColliders.values()];
    this.active = [...this.staticColliders, ...this.gateColliders];
    this.activeNpc = [...this.staticNpcColliders, ...this.gateColliders];
    this.setExtraColliders(this.facilities.dynamicColliders, 'kitchen');
    this.fixedOccluders = [...structures.cameraOccluders, ...this.facilities.cameraOccluders, this.warung];
    // Nothing here moves except the water, clouds, villagers and a few animated parts.
    freeze(terrain);
    for (const o of structures.group.children) freeze(o);
    this.vegetation.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) freeze(o);
    });
    for (const o of this.facilities.group.children) freeze(o);
    freeze(this.warung);
    for (const b of this.buildings) {
      // The walls, floor and roof never move (sparkles and contents do).
      freeze(b.exterior);
    }
    for (const o of this.regionProps.group.children) freeze(o);
    this.props = [
      { id: 'seed-crate', x: SEED_CRATE_POS.x, z: SEED_CRATE_POS.z, mesh: structures.seedCrate },
      { id: 'compost-bin', x: COMPOST_BIN_POS.x, z: COMPOST_BIN_POS.z, mesh: structures.compostBin },
      // v1.2: the well fills the watering can.
      { id: 'well', x: WELL.x, z: WELL.z, mesh: structures.well },
    ];
    this.wellBucket = structures.wellBucket;
  }

  /**
   * The ground's colour for the season (v1.4): the grass turns a little straw-yellow in the
   * dry season. The terrain's own colours are multiplied, so paths and sand stay readable.
   */
  setSeason(season: 'rainy' | 'dry'): void {
    const mat = this.terrain.material as THREE.MeshStandardMaterial;
    mat.color.set(season === 'dry' ? '#f2e7b8' : '#ffffff');
  }

  /** Colliders in effect now: everything solid plus the gates of locked regions. */
  get colliders(): readonly Collider[] {
    return this.active;
  }

  /** Colliders as villagers and workers meet them (the market counter rather than the whole stall). */
  get npcColliders(): readonly Collider[] {
    return this.activeNpc;
  }

  readonly bounds = (p: Point2): Point2 => constrainToWorld(p);

  setUnlockedRegions(regions: readonly RegionId[]): void {
    const key = [...regions].sort().join(',');
    if (key === this.unlockedKey) return;
    this.unlockedKey = key;
    this.regionProps.setUnlocked(regions);
    this.gateColliders = [...this.regionProps.gateColliders].filter(([id]) => !regions.includes(id)).map(([, c]) => c);
    this.rebuildColliders();
  }

  private rebuildColliders(): void {
    const dynamic = [...this.dynamic.values()].flat();
    this.active = [...this.staticColliders, ...this.gateColliders, ...dynamic];
    this.activeNpc = [...this.staticNpcColliders, ...this.gateColliders, ...dynamic];
  }

  /** Colliders that change with the game: placed structures, trees and so on. */
  setExtraColliders(colliders: readonly Collider[], group = 'structures'): void {
    if (this.dynamic.get(group) === colliders) return;
    this.dynamic.set(group, colliders);
    this.rebuildColliders();
  }

  /** Round obstacles (trees, rocks) near a point, so nothing is built on top of them. */
  treesNear(x: number, z: number, radius: number): Array<{ x: number; z: number; r: number }> {
    const out: Array<{ x: number; z: number; r: number }> = [];
    for (const c of this.staticColliders) if (c.kind === 'circle' && Math.hypot(c.x - x, c.z - z) < radius + c.r) out.push({ x: c.x, z: c.z, r: c.r });
    return out;
  }

  /** Large meshes the camera should not pass through (a building's only while the farmer is outside it). */
  get cameraOccluders(): readonly THREE.Object3D[] {
    const from = [this.farmhouse.occluders, ...this.buildings.map((b) => b.occluders)];
    const cached = this.occluderCache;
    if (!cached || cached.from.length !== from.length || cached.from.some((l, i) => l !== from[i])) this.occluderCache = { from, list: [...this.fixedOccluders, ...from.flat()] };
    return this.occluderCache!.list;
  }

  /** Ground height, or the floor and steps of a building where the farmer can walk on them. */
  heightAt(x: number, z: number): number {
    let h = terrainHeight(x, z);
    const floor = farmhouseFloorAt(x, z);
    if (floor !== null) h = Math.max(h, floor);
    for (const b of this.buildings) {
      const f = b.floorAt(x, z);
      if (f !== null) h = Math.max(h, f);
    }
    return h;
  }

  /** The walk-in building the farmer is in, if any (the farmhouse is separate). */
  buildingAt(x: number, z: number): WalkInBuilding | null {
    for (const b of this.buildings) if (b.contains(x, z)) return b;
    return null;
  }

  private swayClock = 0;

  /** Hides each outer region’s plants while the player is far from it (they are behind hills). */
  updateDetail(x: number, z: number): void {
    for (const r of this.vegetation.regionGroups.values()) r.group.visible = Math.hypot(x - r.x, z - r.z) < 80;
    for (const b of this.buildings) b.updateDetail(x, z);
  }

  update(time: number, dt: number): void {
    // Wind sway is subtle; 30 updates a second are plenty.
    this.swayClock += dt;
    if (this.swayClock >= 1 / 30) {
      this.swayClock = 0;
      this.vegetation.update(time);
    }
    this.facilities.update(time, dt);
    // The sambal kitchen's walls once it is built, its pegged-out site before.
    this.setExtraColliders(this.facilities.dynamicColliders, 'kitchen');
    this.farmhouse.update(dt);
    for (const b of this.buildings) b.update(dt);
    this.wellBucket.update(dt);
    this.regionProps.update(time);
    this.water.position.y = -0.62 + Math.sin(time * 0.8) * 0.02;
  }
}
