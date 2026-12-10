/**
 * Data-driven plant catalog. Every plant in the game is described here; systems read
 * these definitions instead of hard-coding crop behaviour. Adding a crop means adding
 * an entry (and, later, a GLB model keyed by its id).
 *
 * Oil palm is intentionally absent and must never be added (see tests/unit/crops.test.ts).
 */

export type PlantCategory = 'tropical-fruit' | 'plantation-crop' | 'spice' | 'food-crop';
export type RegionId = 'tropical-lowland' | 'highland-plantation' | 'spice-garden' | 'fruit-orchard';
export type Cultivation = 'outdoor' | 'indoor' | 'both';
/** Field crops grow on farm plots, orchard crops in tree slots, rice in the flooded paddies (v1.4). */
export type PlotType = 'field' | 'orchard' | 'paddy';
export type CropArchetype = 'stalk' | 'bush' | 'rosette' | 'root' | 'vine' | 'tree' | 'paddy';

export const GROWTH_STAGES = ['seed', 'sprout', 'growing', 'mature', 'ready'] as const;
export type GrowthStage = (typeof GROWTH_STAGES)[number];

export const STAGE_LABELS: Record<GrowthStage, string> = {
  seed: 'Seed',
  sprout: 'Sprout',
  growing: 'Growing',
  mature: 'Mature',
  ready: 'Harvest ready',
};

export interface CareBonuses {
  /** Extra produce when the crop was watered before it became ready. */
  wateredYieldBonus: number;
  /** Extra produce when compost fertilizer was applied before it became ready. */
  fertilizedYieldBonus: number;
}

export interface CropVisual {
  archetype: CropArchetype;
  foliage: string;
  produce: string;
  /** Approximate mature height in metres. */
  height: number;
}

export interface CropDefinition {
  id: string;
  displayName: string;
  category: PlantCategory;
  seed: { itemId: string; quantity: number };
  growthDurationSec: number;
  /** Progress fractions at which sprout, growing and mature begin. Ready is always 1. */
  stageThresholds: readonly [number, number, number];
  baseYield: number;
  /** Seeds returned on harvest, so a player can always replant. */
  seedReturn: number;
  baseSellPrice: number;
  care: CareBonuses;
  regions: readonly RegionId[];
  cultivation: Cultivation;
  plotType: PlotType;
  unlockLevel: number;
  /** Rare varieties are found by exploring, never bought or ordered. */
  rare?: boolean;
  /** Indonesian name for rare varieties. */
  localName?: string;
  /** The harvested item's name when it is not the crop's (rice is harvested as unhulled rice, gabah). */
  harvestName?: string;
  visual: CropVisual;
}

const DEFAULT_THRESHOLDS = [0.12, 0.4, 0.75] as const;
const STANDARD_CARE: CareBonuses = { wateredYieldBonus: 1, fertilizedYieldBonus: 1 };

type CropInput = Omit<CropDefinition, 'seed' | 'stageThresholds' | 'care'> &
  Partial<Pick<CropDefinition, 'stageThresholds' | 'care'>>;

function crop(input: CropInput): CropDefinition {
  return {
    ...input,
    seed: { itemId: `seed-${input.id}`, quantity: 1 },
    stageThresholds: input.stageThresholds ?? DEFAULT_THRESHOLDS,
    care: input.care ?? STANDARD_CARE,
  };
}

const MIN = 60;

/*
 * Growth times in real minutes (one game hour is one real minute). v1.8 shortened them, the
 * long ones most (a mentor found the waits too long): corn 1.5 → 1 min, rice 7 → 4, cassava
 * 15 → 7, mango 40 → 15, durian 90 → 30. Watering takes 35% off (v1.9.1; 15% in v1.8) and
 * compost 15% (farming.ts, WATER_SPEEDUP / COMPOST_SPEEDUP). Prices are unchanged; harvest XP
 * follows the time (harvestXp).
 */

export const CROPS: readonly CropDefinition[] = [
  // Tropical Lowland: field crops
  crop({ id: 'corn', displayName: 'Corn', category: 'food-crop', growthDurationSec: 60, baseYield: 2, seedReturn: 1, baseSellPrice: 6, regions: ['tropical-lowland'], cultivation: 'outdoor', plotType: 'field', unlockLevel: 1, visual: { archetype: 'stalk', foliage: '#5f9e3a', produce: '#f2c230', height: 1.5 } }),
  crop({ id: 'chili', displayName: 'Chili', category: 'food-crop', growthDurationSec: 2 * MIN, baseYield: 3, seedReturn: 1, baseSellPrice: 9, regions: ['tropical-lowland'], cultivation: 'both', plotType: 'field', unlockLevel: 1, visual: { archetype: 'bush', foliage: '#3f8a3a', produce: '#d2361f', height: 0.7 } }),
  crop({ id: 'tomato', displayName: 'Tomato', category: 'food-crop', growthDurationSec: 3 * MIN, baseYield: 3, seedReturn: 1, baseSellPrice: 11, regions: ['tropical-lowland'], cultivation: 'both', plotType: 'field', unlockLevel: 1, visual: { archetype: 'bush', foliage: '#4c9440', produce: '#e04a2c', height: 0.85 } }),
  // v1.4: rice in the terraced paddies. Real rice takes about as long as chili or tomatoes
  // (3–4 months) and yields well; gabah fetches about what dried corn does at a market.
  crop({ id: 'rice', displayName: 'Rice', harvestName: 'Unhulled rice', category: 'food-crop', growthDurationSec: 4 * MIN, baseYield: 5, seedReturn: 1, baseSellPrice: 6, regions: ['tropical-lowland'], cultivation: 'outdoor', plotType: 'paddy', unlockLevel: 1, visual: { archetype: 'paddy', foliage: '#6fae3e', produce: '#e3bf4a', height: 0.95 } }),
  crop({ id: 'sweet-potato', displayName: 'Sweet Potato', category: 'food-crop', growthDurationSec: 5 * MIN, baseYield: 3, seedReturn: 1, baseSellPrice: 16, regions: ['tropical-lowland'], cultivation: 'outdoor', plotType: 'field', unlockLevel: 2, visual: { archetype: 'vine', foliage: '#4f8f3c', produce: '#8a3f6b', height: 0.35 } }),
  crop({ id: 'cassava', displayName: 'Cassava', category: 'food-crop', growthDurationSec: 7 * MIN, baseYield: 3, seedReturn: 1, baseSellPrice: 20, regions: ['tropical-lowland'], cultivation: 'outdoor', plotType: 'field', unlockLevel: 3, visual: { archetype: 'root', foliage: '#4a8a35', produce: '#9a6a3a', height: 1.3 } }),
  crop({ id: 'pineapple', displayName: 'Pineapple', category: 'tropical-fruit', growthDurationSec: 10 * MIN, baseYield: 2, seedReturn: 1, baseSellPrice: 38, regions: ['tropical-lowland'], cultivation: 'outdoor', plotType: 'field', unlockLevel: 3, visual: { archetype: 'rosette', foliage: '#5d8f4a', produce: '#f0a92e', height: 0.8 } }),
  // Tropical Lowland: trees
  crop({ id: 'banana', displayName: 'Banana', category: 'tropical-fruit', growthDurationSec: 9 * MIN, baseYield: 6, seedReturn: 1, baseSellPrice: 10, regions: ['tropical-lowland'], cultivation: 'outdoor', plotType: 'orchard', unlockLevel: 4, visual: { archetype: 'tree', foliage: '#6aa83e', produce: '#f3d250', height: 3.2 } }),
  crop({ id: 'mango', displayName: 'Mango', category: 'tropical-fruit', growthDurationSec: 15 * MIN, baseYield: 5, seedReturn: 1, baseSellPrice: 20, regions: ['tropical-lowland'], cultivation: 'outdoor', plotType: 'orchard', unlockLevel: 6, visual: { archetype: 'tree', foliage: '#2f7a35', produce: '#f2a33a', height: 4 } }),
  crop({ id: 'coconut', displayName: 'Coconut', category: 'tropical-fruit', growthDurationSec: 16 * MIN, baseYield: 4, seedReturn: 1, baseSellPrice: 26, regions: ['tropical-lowland'], cultivation: 'outdoor', plotType: 'orchard', unlockLevel: 6, visual: { archetype: 'tree', foliage: '#5a9a3a', produce: '#7a5a2a', height: 4.5 } }),
  crop({ id: 'cacao', displayName: 'Cacao', category: 'plantation-crop', growthDurationSec: 18 * MIN, baseYield: 5, seedReturn: 1, baseSellPrice: 24, regions: ['tropical-lowland'], cultivation: 'outdoor', plotType: 'orchard', unlockLevel: 8, visual: { archetype: 'tree', foliage: '#356b2c', produce: '#b0602a', height: 3.5 } }),
  // Highland Plantation
  crop({ id: 'strawberry', displayName: 'Strawberry', category: 'tropical-fruit', growthDurationSec: 6 * MIN, baseYield: 4, seedReturn: 1, baseSellPrice: 12, regions: ['highland-plantation'], cultivation: 'both', plotType: 'field', unlockLevel: 5, visual: { archetype: 'bush', foliage: '#3f7f3a', produce: '#d8283c', height: 0.35 } }),
  crop({ id: 'tea', displayName: 'Tea', category: 'plantation-crop', growthDurationSec: 10 * MIN, baseYield: 5, seedReturn: 1, baseSellPrice: 14, regions: ['highland-plantation'], cultivation: 'outdoor', plotType: 'field', unlockLevel: 5, visual: { archetype: 'bush', foliage: '#3d7a2f', produce: '#8fc05a', height: 0.9 } }),
  crop({ id: 'coffee', displayName: 'Coffee', category: 'plantation-crop', growthDurationSec: 15 * MIN, baseYield: 5, seedReturn: 1, baseSellPrice: 22, regions: ['highland-plantation'], cultivation: 'outdoor', plotType: 'field', unlockLevel: 6, visual: { archetype: 'bush', foliage: '#2f6a30', produce: '#a3241c', height: 1.4 } }),
  // Spice Garden
  crop({ id: 'lemongrass', displayName: 'Lemongrass', category: 'spice', growthDurationSec: 5 * MIN, baseYield: 4, seedReturn: 1, baseSellPrice: 9, regions: ['spice-garden'], cultivation: 'both', plotType: 'field', unlockLevel: 7, visual: { archetype: 'stalk', foliage: '#86b54a', produce: '#c8d67a', height: 1.1 } }),
  crop({ id: 'ginger', displayName: 'Ginger', category: 'spice', growthDurationSec: 7 * MIN, baseYield: 3, seedReturn: 1, baseSellPrice: 16, regions: ['spice-garden'], cultivation: 'both', plotType: 'field', unlockLevel: 7, visual: { archetype: 'root', foliage: '#4f9a3f', produce: '#d8b27a', height: 0.9 } }),
  crop({ id: 'turmeric', displayName: 'Turmeric', category: 'spice', growthDurationSec: 7 * MIN, baseYield: 3, seedReturn: 1, baseSellPrice: 16, regions: ['spice-garden'], cultivation: 'both', plotType: 'field', unlockLevel: 7, visual: { archetype: 'root', foliage: '#5a9e45', produce: '#e59a1e', height: 0.9 } }),
  crop({ id: 'pepper', displayName: 'Pepper', category: 'spice', growthDurationSec: 12 * MIN, baseYield: 4, seedReturn: 1, baseSellPrice: 20, regions: ['spice-garden'], cultivation: 'outdoor', plotType: 'field', unlockLevel: 8, visual: { archetype: 'vine', foliage: '#3b7d34', produce: '#2a3a22', height: 1.8 } }),
  crop({ id: 'vanilla', displayName: 'Vanilla', category: 'plantation-crop', growthDurationSec: 16 * MIN, baseYield: 3, seedReturn: 1, baseSellPrice: 40, regions: ['spice-garden'], cultivation: 'both', plotType: 'field', unlockLevel: 9, visual: { archetype: 'vine', foliage: '#4a8a3a', produce: '#3d2a1a', height: 1.8 } }),
  crop({ id: 'cloves', displayName: 'Cloves', category: 'spice', growthDurationSec: 20 * MIN, baseYield: 4, seedReturn: 1, baseSellPrice: 34, regions: ['spice-garden'], cultivation: 'outdoor', plotType: 'orchard', unlockLevel: 9, visual: { archetype: 'tree', foliage: '#2f6e34', produce: '#9b3b2a', height: 4.2 } }),
  crop({ id: 'nutmeg', displayName: 'Nutmeg', category: 'spice', growthDurationSec: 24 * MIN, baseYield: 4, seedReturn: 1, baseSellPrice: 38, regions: ['spice-garden'], cultivation: 'outdoor', plotType: 'orchard', unlockLevel: 10, visual: { archetype: 'tree', foliage: '#2c6630', produce: '#c9863a', height: 4.2 } }),
  // Fruit Orchard
  crop({ id: 'salak', displayName: 'Salak', category: 'tropical-fruit', growthDurationSec: 12 * MIN, baseYield: 6, seedReturn: 1, baseSellPrice: 12, regions: ['fruit-orchard'], cultivation: 'outdoor', plotType: 'field', unlockLevel: 9, visual: { archetype: 'rosette', foliage: '#3e6e33', produce: '#7a3e22', height: 1.6 } }),
  crop({ id: 'rambutan', displayName: 'Rambutan', category: 'tropical-fruit', growthDurationSec: 18 * MIN, baseYield: 8, seedReturn: 1, baseSellPrice: 10, regions: ['fruit-orchard'], cultivation: 'outdoor', plotType: 'orchard', unlockLevel: 9, visual: { archetype: 'tree', foliage: '#336f2e', produce: '#d0302a', height: 4 } }),
  crop({ id: 'mangosteen', displayName: 'Mangosteen', category: 'tropical-fruit', growthDurationSec: 20 * MIN, baseYield: 6, seedReturn: 1, baseSellPrice: 16, regions: ['fruit-orchard'], cultivation: 'outdoor', plotType: 'orchard', unlockLevel: 10, visual: { archetype: 'tree', foliage: '#2b6a33', produce: '#5a2346', height: 4 } }),
  crop({ id: 'durian', displayName: 'Durian', category: 'tropical-fruit', growthDurationSec: 30 * MIN, baseYield: 3, seedReturn: 1, baseSellPrice: 70, regions: ['fruit-orchard'], cultivation: 'outdoor', plotType: 'orchard', unlockLevel: 11, visual: { archetype: 'tree', foliage: '#2e6b2f', produce: '#a7a23a', height: 5 } }),
  // Rare varieties: never sold in the shop or requested in orders; found by exploring.
  crop({ id: 'honey-pineapple', displayName: 'Honey Pineapple', localName: 'Nanas madu', rare: true, category: 'tropical-fruit', growthDurationSec: 12 * MIN, baseYield: 2, seedReturn: 1, baseSellPrice: 70, regions: ['tropical-lowland'], cultivation: 'outdoor', plotType: 'field', unlockLevel: 1, visual: { archetype: 'rosette', foliage: '#6a9a4a', produce: '#f7c548', height: 0.8 } }),
  crop({ id: 'gayo-coffee', displayName: 'Gayo Coffee', localName: 'Kopi Gayo', rare: true, category: 'plantation-crop', growthDurationSec: 16 * MIN, baseYield: 5, seedReturn: 1, baseSellPrice: 40, regions: ['highland-plantation'], cultivation: 'outdoor', plotType: 'field', unlockLevel: 1, visual: { archetype: 'bush', foliage: '#2a5f2c', produce: '#7a1a14', height: 1.4 } }),
  crop({ id: 'red-ginger', displayName: 'Red Ginger', localName: 'Jahe merah', rare: true, category: 'spice', growthDurationSec: 9 * MIN, baseYield: 3, seedReturn: 1, baseSellPrice: 32, regions: ['spice-garden'], cultivation: 'both', plotType: 'field', unlockLevel: 1, visual: { archetype: 'root', foliage: '#4a8f3a', produce: '#c2453a', height: 0.9 } }),
];

const CROP_INDEX = new Map(CROPS.map((c) => [c.id, c]));

export function getCrop(id: string): CropDefinition | undefined {
  return CROP_INDEX.get(id);
}

export function cropForSeedItem(itemId: string): CropDefinition | undefined {
  return CROPS.find((c) => c.seed.itemId === itemId);
}

/** XP for harvesting a crop: longer crops are worth more, from 2 to 40. */
export function harvestXp(crop: CropDefinition): number {
  return Math.min(40, Math.max(2, Math.round(crop.growthDurationSec / 60)));
}
