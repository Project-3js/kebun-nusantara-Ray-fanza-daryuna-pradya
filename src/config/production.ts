/**
 * Data-driven production: buildings, their upgrade levels and their recipes. Balancing
 * happens here, not in code. Phase 2 recipes use only crops a new player can grow.
 */

export interface ItemAmount {
  itemId: string;
  quantity: number;
}

export interface RecipeDefinition {
  id: string;
  buildingId: string;
  inputs: readonly ItemAmount[];
  output: ItemAmount;
  durationSec: number;
}

export interface BuildingLevel {
  /** Jobs that can be queued at once, including the one in progress. */
  queueSlots: number;
  /** Finished goods the building can hold before production pauses. */
  storageItems: number;
  /** Coins to reach the next level; null at max level. */
  upgradeCost: number | null;
  /** Production speed: job time is divided by this. */
  speed: number;
}

export interface BuildingDefinition {
  id: string;
  name: string;
  localName: string;
  description: string;
  /** Coins to build. 0 means the player starts with it. */
  buildCost: number;
  levels: readonly BuildingLevel[];
}

export const BUILDINGS: readonly BuildingDefinition[] = [
  {
    id: 'corn-mill',
    name: 'Mill',
    localName: 'Penggilingan',
    description: 'A stone mill that hulls unhulled rice into milled rice and grinds corn into flour and dried chili into powder.',
    buildCost: 0,
    levels: [
      { queueSlots: 2, storageItems: 6, upgradeCost: 100, speed: 1 },
      { queueSlots: 3, storageItems: 10, upgradeCost: 250, speed: 1.15 },
      { queueSlots: 4, storageItems: 15, upgradeCost: null, speed: 1.3 },
    ],
  },
  {
    id: 'sambal-kitchen',
    name: 'Sambal kitchen',
    localName: 'Dapur sambal',
    description: 'An open-air kitchen with a clay stove and a stone cobek for sambal, sauces, snacks and drinks.',
    buildCost: 150,
    levels: [
      { queueSlots: 2, storageItems: 6, upgradeCost: 200, speed: 1 },
      { queueSlots: 3, storageItems: 10, upgradeCost: 400, speed: 1.15 },
      { queueSlots: 4, storageItems: 15, upgradeCost: null, speed: 1.3 },
    ],
  },
];

export const RECIPES: readonly RecipeDefinition[] = [
  { id: 'rice-grain', buildingId: 'corn-mill', inputs: [{ itemId: 'rice', quantity: 5 }], output: { itemId: 'rice-grain', quantity: 3 }, durationSec: 90 },
  { id: 'corn-flour', buildingId: 'corn-mill', inputs: [{ itemId: 'corn', quantity: 3 }], output: { itemId: 'corn-flour', quantity: 1 }, durationSec: 60 },
  { id: 'chili-powder', buildingId: 'corn-mill', inputs: [{ itemId: 'chili', quantity: 3 }], output: { itemId: 'chili-powder', quantity: 1 }, durationSec: 80 },
  { id: 'sambal', buildingId: 'sambal-kitchen', inputs: [{ itemId: 'chili', quantity: 2 }, { itemId: 'tomato', quantity: 2 }], output: { itemId: 'sambal', quantity: 1 }, durationSec: 120 },
  { id: 'tomato-sauce', buildingId: 'sambal-kitchen', inputs: [{ itemId: 'tomato', quantity: 3 }], output: { itemId: 'tomato-sauce', quantity: 1 }, durationSec: 90 },
  { id: 'marning', buildingId: 'sambal-kitchen', inputs: [{ itemId: 'corn', quantity: 3 }, { itemId: 'chili', quantity: 1 }], output: { itemId: 'marning', quantity: 1 }, durationSec: 100 },
  { id: 'banana-chips', buildingId: 'sambal-kitchen', inputs: [{ itemId: 'banana', quantity: 3 }], output: { itemId: 'banana-chips', quantity: 1 }, durationSec: 90 },
  { id: 'ginger-drink', buildingId: 'sambal-kitchen', inputs: [{ itemId: 'ginger', quantity: 2 }, { itemId: 'lemongrass', quantity: 1 }], output: { itemId: 'ginger-drink', quantity: 1 }, durationSec: 80 },
];

export function getBuilding(id: string): BuildingDefinition | undefined {
  return BUILDINGS.find((b) => b.id === id);
}

export function getRecipe(id: string): RecipeDefinition | undefined {
  return RECIPES.find((r) => r.id === id);
}

export function recipesFor(buildingId: string): RecipeDefinition[] {
  return RECIPES.filter((r) => r.buildingId === buildingId);
}
