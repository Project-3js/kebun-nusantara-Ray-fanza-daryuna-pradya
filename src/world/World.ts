import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { WORLD } from '../config/gameConfig';
import type { Collider } from './colliders';
import { COMPOST_BIN_POS, SEED_CRATE_POS } from './layout';
import { buildFacilities, type FacilitySet } from './facilities';
import { buildStructures } from './structures';
import { buildTerrain, buildWater, terrainHeight } from './terrain';
import { buildVegetation, type VegetationSet } from './vegetation';

export interface PropTarget {
  id: 'seed-crate' | 'compost-bin';
  x: number;
  z: number;
  mesh: THREE.Object3D;
}

/** The Tropical Lowland: terrain, water, buildings, vegetation and their colliders. */
export class World {
  readonly root = new THREE.Group();
  readonly colliders: Collider[];
  readonly cameraOccluders: THREE.Object3D[];
  readonly props: PropTarget[];
  readonly radius = WORLD.radius;
  private readonly vegetation: VegetationSet;
  readonly facilities: FacilitySet;
  private readonly water: THREE.Mesh;

  constructor(cache: AssetCache, foliageDensity: number) {
    this.root.name = 'world';
    const terrain = buildTerrain();
    this.water = buildWater();
    const structures = buildStructures(cache);
    this.facilities = buildFacilities(cache);
    this.vegetation = buildVegetation(cache, foliageDensity);
    this.root.add(terrain, this.water, structures.group, this.facilities.group, this.vegetation.group);
    this.colliders = [...structures.colliders, ...this.facilities.colliders, ...this.vegetation.colliders];
    this.cameraOccluders = [...structures.cameraOccluders, ...this.facilities.cameraOccluders];
    this.props = [
      { id: 'seed-crate', x: SEED_CRATE_POS.x, z: SEED_CRATE_POS.z, mesh: structures.seedCrate },
      { id: 'compost-bin', x: COMPOST_BIN_POS.x, z: COMPOST_BIN_POS.z, mesh: structures.compostBin },
    ];
  }

  heightAt(x: number, z: number): number {
    return terrainHeight(x, z);
  }

  update(time: number, dt: number): void {
    this.vegetation.update(time);
    this.facilities.update(time, dt);
    this.water.position.y = -0.62 + Math.sin(time * 0.8) * 0.02;
  }
}
