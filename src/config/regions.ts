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
  { id: 'highland-plantation', name: 'Highland Plantation', description: 'Cool terraced slopes for coffee, tea and strawberries.', startUnlocked: false, unlock: { level: 8, coins: 2500 } },
  { id: 'spice-garden', name: 'Spice Garden', description: 'Shaded gardens of cloves, nutmeg, vanilla and rhizomes.', startUnlocked: false, unlock: { level: 10, coins: 5000 } },
  { id: 'fruit-orchard', name: 'Fruit Orchard', description: 'Old orchards of durian, rambutan, mangosteen and salak.', startUnlocked: false, unlock: { level: 12, coins: 8000 } },
];

export function getRegion(id: RegionId): RegionDefinition | undefined {
  return REGIONS.find((r) => r.id === id);
}
