import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import type { RegionId } from '../config/crops';
import type { Collider, Point2 } from './colliders';
import { buildFacilities, type FacilitySet } from './facilities';
import { COMPOST_BIN_POS, SEED_CRATE_POS, WELL } from './layout';
import type { WellBucket } from './well';
import { NpcManager } from './npcs';
import { buildRegionProps, type RegionPropSet } from './regionProps';
import { EMBUNG_LEVEL, POND_COLLIDER, PUMP, ROPE_POST, Sawah } from './sawah';
import { buildStructures } from './structures';
import { Farmhouse, farmhouseColliders, farmhouseFloorAt } from './farmhouse';
import { capingGeometry } from '../player/characterModel';
import { buildTerrain, buildWater, naturalHeight, terrainHeight } from './terrain';
import { levelAt, nearKali } from './kali';
import { buildVegetation, type VegetationSet } from './vegetation';
import { constrainToWorld } from './walkable';
import { freeze } from '../rendering/adaptiveResolution';
import type { WalkInBuilding } from './walkIn';
import { buildWarung, warungColliders, warungPlayerColliders } from './warung';
import { buildMarketSquare, type MarketSquareSet } from './marketSquare';
import { buildKali, type KaliSet } from './kaliView';
import { buildFishingSpots, type FishingView } from './fishingView';
import type { FishingSpot } from '../config/fishing';

export interface PropTarget {
  id: 'seed-crate' | 'compost-bin' | 'well' | 'pump' | 'rope';
  x: number;
  z: number;
  mesh: THREE.Object3D;
  /** Where to walk to when it is tapped from afar. */
  stand?: { x: number; z: number };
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
  /** The rice paddies' terraces and dikes, the pump, tali kaleng, saung, birds and ducks (v1.4, v1.7). */
  readonly sawah: Sawah;
  private readonly vegetation: VegetationSet;
  private readonly water: THREE.Mesh;
  /** The kali (v1.9): the spring stream into the embung and the spill out of it. */
  readonly kali: KaliSet;
  /** The fishing spots' landings, and the line and float while fishing (v1.10). */
  readonly fishing: FishingView;
  private readonly terrain: THREE.Mesh;
  private readonly staticColliders: Collider[];
  /** The same for villagers: the market's counter instead of the whole stall (v1.6). */
  private readonly staticNpcColliders: Collider[];
  private active: Collider[];
  private activeNpc: Collider[];
  /** Warung Mbok Ijah (v1.6). */
  readonly warung: THREE.Mesh;
  /** The market square by the west gapura (v1.14): paving, the fruit stall, the arch, pennants. */
  readonly marketSquare: MarketSquareSet;
  private unlockedKey = '';
  private gateColliders: Collider[] = [];
  private readonly dynamic = new Map<string, readonly Collider[]>();

  constructor(cache: AssetCache, foliageDensity: number) {
    this.root.name = 'world';
    const terrain = buildTerrain();
    this.terrain = terrain;
    this.water = buildWater();
    this.kali = buildKali(cache, terrain.material as THREE.Material);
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
    this.marketSquare = buildMarketSquare(cache);
    this.fishing = buildFishingSpots(cache, (x, z) => this.heightAt(x, z));
    this.root.add(terrain, this.water, this.kali.group, structures.group, this.farmhouse.group, this.facilities.group, this.regionProps.group, this.vegetation.group, this.npcs.group, this.sawah.group, this.warung, this.marketSquare.group, this.fishing.group);
    // The sambal kitchen's walls only stand once it is built (setExtraColliders, 'kitchen').
    const fixedBuildings = this.buildings.filter((b) => b.id !== 'sambal-kitchen');
    const shared = [...structures.colliders, ...farmhouseColliders(), ...fixedBuildings.flatMap((b) => b.colliders), ...this.vegetation.colliders, ...this.kali.colliders, ...this.marketSquare.colliders];
    // v1.7: the farmer no longer walks into the embung (villagers' walking grid kept clear of it already).
    this.staticColliders = [...shared, ...this.facilities.colliders, ...warungPlayerColliders(), POND_COLLIDER];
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
    for (const o of this.marketSquare.group.children) freeze(o);
    this.props = [
      { id: 'seed-crate', x: SEED_CRATE_POS.x, z: SEED_CRATE_POS.z, mesh: structures.seedCrate },
      { id: 'compost-bin', x: COMPOST_BIN_POS.x, z: COMPOST_BIN_POS.z, mesh: structures.compostBin },
      // v1.2: the well fills the watering can.
      { id: 'well', x: WELL.x, z: WELL.z, mesh: structures.well },
      // v1.7: the pump by the embung waters the paddies; the tali kaleng scares birds off them.
      { id: 'pump', x: PUMP.x, z: PUMP.z, mesh: this.sawah.pumpMesh, stand: PUMP.stand },
      { id: 'rope', x: ROPE_POST.x, z: ROPE_POST.z, mesh: this.sawah.ropePostMesh, stand: ROPE_POST.stand },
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
    // v1.7: the embung runs lower in the dry season, when the pump draws on it.
    this.embungLevel = EMBUNG_LEVEL[season];
    // v1.9: and no longer spills into the southern stream.
    this.kali.setSeason(season);
  }

  private embungLevel: number = EMBUNG_LEVEL.rainy;

  /** The embung's water surface now (it bobs a little). */
  get waterLevel(): number {
    return this.water.position.y;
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
    // v1.9: over the kali's stepping stones and footbridge.
    const crossing = this.kali.floorAt(x, z);
    if (crossing !== null) h = Math.max(h, crossing);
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
    this.facilities.updateDetail(x, z);
    // v1.9: the kali lies in the lowland basin; from the regions behind the hills it can't be seen.
    this.kali.group.visible = Math.hypot(x, z) < 90;
    this.fishing.group.visible = this.kali.group.visible;
  }

  /** The water's surface where a fishing spot's float lands (v1.10). */
  fishingWaterY(spot: FishingSpot): number {
    if (spot.water === 'embung') return this.embungLevel;
    const k = nearKali(spot.bob.x, spot.bob.z, naturalHeight);
    return k ? levelAt(k.id, k.s, naturalHeight) : this.heightAt(spot.bob.x, spot.bob.z);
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
    this.kali.update(dt);
    this.water.position.y = this.embungLevel + Math.sin(time * 0.8) * 0.02;
    // v1.13: the ripples drift slowly, as on still water.
    const ripples = (this.water.material as THREE.MeshStandardMaterial).map;
    if (ripples) ripples.offset.set(Math.sin(time * 0.05) * 0.4, (time * 0.015) % 1);
  }
}
