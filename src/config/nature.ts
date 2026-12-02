import type { RegionId } from './crops';

/**
 * Trees the player can interact with (v1.1). Decorative trees stay part of the scenery and
 * are never interactive; these are placed by hand so they have stable ids for saves.
 */

export type TreeSpeciesId = 'sengon' | 'jati' | 'tusam' | 'beringin';

export interface TreeSpecies {
  id: TreeSpeciesId;
  name: string;
  localName: string;
  /** Axe chops to fell it; 0 for protected species. */
  hits: number;
  /** Wood it gives when felled. */
  wood: number;
  /** Time for the stump to grow back into a full tree. */
  regrowMs: number;
}

export const TREE_SPECIES: Readonly<Record<TreeSpeciesId, TreeSpecies>> = {
  sengon: { id: 'sengon', name: 'Sengon', localName: 'Sengon', hits: 3, wood: 3, regrowMs: 15 * 60_000 },
  tusam: { id: 'tusam', name: 'Sumatran pine', localName: 'Tusam', hits: 4, wood: 4, regrowMs: 25 * 60_000 },
  jati: { id: 'jati', name: 'Teak', localName: 'Jati', hits: 5, wood: 6, regrowMs: 40 * 60_000 },
  beringin: { id: 'beringin', name: 'Banyan', localName: 'Beringin', hits: 0, wood: 0, regrowMs: 0 },
};

export type TreeCategory = 'harvestable' | 'protected';

export interface NatureTree {
  id: string;
  species: TreeSpeciesId;
  category: TreeCategory;
  region: RegionId;
  x: number;
  z: number;
  /** Shown when someone tries to cut a protected tree. */
  note?: string;
}

export const NATURE_TREES: readonly NatureTree[] = [
  // The village woodlot, south-west of the farm.
  { id: 'woodlot-1', species: 'sengon', category: 'harvestable', region: 'tropical-lowland', x: -20, z: -35 },
  { id: 'woodlot-2', species: 'sengon', category: 'harvestable', region: 'tropical-lowland', x: -14, z: -38 },
  { id: 'woodlot-3', species: 'sengon', category: 'harvestable', region: 'tropical-lowland', x: -8, z: -35 },
  { id: 'woodlot-4', species: 'sengon', category: 'harvestable', region: 'tropical-lowland', x: -14, z: -32 },
  { id: 'woodlot-5', species: 'sengon', category: 'harvestable', region: 'tropical-lowland', x: -2, z: -35 },
  { id: 'woodlot-6', species: 'jati', category: 'harvestable', region: 'tropical-lowland', x: -23, z: -29 },
  { id: 'woodlot-7', species: 'jati', category: 'harvestable', region: 'tropical-lowland', x: -8, z: -41 },
  { id: 'woodlot-8', species: 'jati', category: 'harvestable', region: 'tropical-lowland', x: -20, z: -29 },
  { id: 'highland-pine-1', species: 'tusam', category: 'harvestable', region: 'highland-plantation', x: -12, z: -126 },
  { id: 'highland-pine-2', species: 'tusam', category: 'harvestable', region: 'highland-plantation', x: 9, z: -126 },
  { id: 'highland-pine-3', species: 'tusam', category: 'harvestable', region: 'highland-plantation', x: 18, z: -114 },
  { id: 'spice-teak', species: 'jati', category: 'harvestable', region: 'spice-garden', x: -120, z: -12 },
  { id: 'spice-sengon', species: 'sengon', category: 'harvestable', region: 'spice-garden', x: -129, z: 3 },
  { id: 'orchard-sengon', species: 'sengon', category: 'harvestable', region: 'fruit-orchard', x: 99, z: -12 },
  { id: 'orchard-teak', species: 'jati', category: 'harvestable', region: 'fruit-orchard', x: 120, z: -6 },
  // Protected: old banyans are left standing.
  { id: 'village-banyan', species: 'beringin', category: 'protected', region: 'tropical-lowland', x: 19, z: -35, note: 'This old banyan shelters the village. It is never cut.' },
  { id: 'spice-banyan', species: 'beringin', category: 'protected', region: 'spice-garden', x: -123, z: 9, note: 'The spice growers protect this banyan. It is never cut.' },
];

export function getNatureTree(id: string): NatureTree | undefined {
  return NATURE_TREES.find((t) => t.id === id);
}

/** Radius around each tree where nothing can be built. */
export const TREE_CLEARANCE = 2.2;

/** Radius around each interactive tree kept free of decorative plants, so groves read clearly. */
export const DECOR_CLEARANCE = 4.5;
