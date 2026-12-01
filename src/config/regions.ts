import type { RegionId } from './crops';

export interface RegionDefinition {
  id: RegionId;
  name: string;
  description: string;
  startUnlocked: boolean;
  /** Configurable unlock requirements, enforced by the region system in Phase 3. */
  unlock: { level: number; coins: number };
}

export const REGIONS: readonly RegionDefinition[] = [
  { id: 'tropical-lowland', name: 'Tropical Lowland', description: 'Warm, flat farmland with coconut palms and banana groves. Your starting farm.', startUnlocked: true, unlock: { level: 1, coins: 0 } },
  { id: 'highland-plantation', name: 'Highland Plantation', description: 'Cool terraced slopes north of the farm, for tea, coffee and strawberries.', startUnlocked: false, unlock: { level: 5, coins: 500 } },
  { id: 'spice-garden', name: 'Spice Garden', description: 'Shaded gardens to the west: ginger, turmeric, lemongrass, pepper, vanilla, cloves and nutmeg.', startUnlocked: false, unlock: { level: 7, coins: 1000 } },
  { id: 'fruit-orchard', name: 'Fruit Orchard', description: 'Old orchards to the east: durian, rambutan, mangosteen and salak.', startUnlocked: false, unlock: { level: 9, coins: 1600 } },
];

export function getRegion(id: RegionId): RegionDefinition | undefined {
  return REGIONS.find((r) => r.id === id);
}
