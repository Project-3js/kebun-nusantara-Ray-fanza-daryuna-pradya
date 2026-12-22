import type { CraftKind } from '../crafting/minigames';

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
  /** v1.12: how it is made by hand (pounded, turned, ground or roasted). */
  craft: CraftKind;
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
  // v1.9: one workshop in each outer region, for what grows there. They stand behind the
  // region's gate, so they can only be built once the region is open.
  {
    id: 'tea-house',
    name: 'Tea house',
    localName: 'Rumah teh & kopi',
    description: 'A highland workshop with drying trays and a roaster: tea is withered and dried, coffee roasted and ground, strawberries cooked into jam.',
    buildCost: 300,
    levels: [
      { queueSlots: 2, storageItems: 6, upgradeCost: 300, speed: 1 },
      { queueSlots: 3, storageItems: 10, upgradeCost: 600, speed: 1.15 },
      { queueSlots: 4, storageItems: 15, upgradeCost: null, speed: 1.3 },
    ],
  },
  {
    id: 'spice-shed',
    name: 'Spice drying shed',
    localName: 'Jemuran rempah',
    description: 'Bamboo racks in the sun and a stone mortar in the shade: spices are dried, cured and ground, and jamu brewed.',
    buildCost: 450,
    levels: [
      { queueSlots: 2, storageItems: 6, upgradeCost: 450, speed: 1 },
      { queueSlots: 3, storageItems: 10, upgradeCost: 900, speed: 1.15 },
      { queueSlots: 4, storageItems: 15, upgradeCost: null, speed: 1.3 },
    ],
  },
  {
    id: 'fruit-kitchen',
    name: 'Fruit kitchen',
    localName: 'Dapur buah',
    description: 'An orchard kitchen with a wide copper pan: fruit is candied, stirred into dodol and served as es buah.',
    buildCost: 600,
    levels: [
      { queueSlots: 2, storageItems: 6, upgradeCost: 600, speed: 1 },
      { queueSlots: 3, storageItems: 10, upgradeCost: 1200, speed: 1.15 },
      { queueSlots: 4, storageItems: 15, upgradeCost: null, speed: 1.3 },
    ],
  },
];

export const RECIPES: readonly RecipeDefinition[] = [
  { id: 'rice-grain', buildingId: 'corn-mill', inputs: [{ itemId: 'rice', quantity: 5 }], output: { itemId: 'rice-grain', quantity: 3 }, durationSec: 90, craft: 'pound' },
  { id: 'corn-flour', buildingId: 'corn-mill', inputs: [{ itemId: 'corn', quantity: 3 }], output: { itemId: 'corn-flour', quantity: 1 }, durationSec: 60, craft: 'turn' },
  { id: 'chili-powder', buildingId: 'corn-mill', inputs: [{ itemId: 'chili', quantity: 3 }], output: { itemId: 'chili-powder', quantity: 1 }, durationSec: 80, craft: 'turn' },
  { id: 'sambal', buildingId: 'sambal-kitchen', inputs: [{ itemId: 'chili', quantity: 2 }, { itemId: 'tomato', quantity: 2 }], output: { itemId: 'sambal', quantity: 1 }, durationSec: 120, craft: 'grind' },
  { id: 'tomato-sauce', buildingId: 'sambal-kitchen', inputs: [{ itemId: 'tomato', quantity: 3 }], output: { itemId: 'tomato-sauce', quantity: 1 }, durationSec: 90, craft: 'roast' },
  { id: 'marning', buildingId: 'sambal-kitchen', inputs: [{ itemId: 'corn', quantity: 3 }, { itemId: 'chili', quantity: 1 }], output: { itemId: 'marning', quantity: 1 }, durationSec: 100, craft: 'roast' },
  { id: 'banana-chips', buildingId: 'sambal-kitchen', inputs: [{ itemId: 'banana', quantity: 3 }], output: { itemId: 'banana-chips', quantity: 1 }, durationSec: 90, craft: 'roast' },
  { id: 'ginger-drink', buildingId: 'sambal-kitchen', inputs: [{ itemId: 'ginger', quantity: 2 }, { itemId: 'lemongrass', quantity: 1 }], output: { itemId: 'ginger-drink', quantity: 1 }, durationSec: 80, craft: 'pound' },
  // v1.9: the region workshops.
  { id: 'dried-tea', buildingId: 'tea-house', inputs: [{ itemId: 'tea', quantity: 4 }], output: { itemId: 'dried-tea', quantity: 1 }, durationSec: 100, craft: 'roast' },
  { id: 'strawberry-jam', buildingId: 'tea-house', inputs: [{ itemId: 'strawberry', quantity: 4 }], output: { itemId: 'strawberry-jam', quantity: 1 }, durationSec: 100, craft: 'turn' },
  { id: 'ground-coffee', buildingId: 'tea-house', inputs: [{ itemId: 'coffee', quantity: 3 }], output: { itemId: 'ground-coffee', quantity: 1 }, durationSec: 120, craft: 'pound' },
  { id: 'gayo-ground', buildingId: 'tea-house', inputs: [{ itemId: 'gayo-coffee', quantity: 3 }], output: { itemId: 'gayo-ground', quantity: 1 }, durationSec: 150, craft: 'pound' },
  { id: 'jamu', buildingId: 'spice-shed', inputs: [{ itemId: 'turmeric', quantity: 2 }, { itemId: 'ginger', quantity: 1 }], output: { itemId: 'jamu', quantity: 1 }, durationSec: 100, craft: 'grind' },
  { id: 'spice-mix', buildingId: 'spice-shed', inputs: [{ itemId: 'pepper', quantity: 1 }, { itemId: 'cloves', quantity: 1 }, { itemId: 'lemongrass', quantity: 1 }], output: { itemId: 'spice-mix', quantity: 1 }, durationSec: 120, craft: 'pound' },
  { id: 'dried-vanilla', buildingId: 'spice-shed', inputs: [{ itemId: 'vanilla', quantity: 3 }], output: { itemId: 'dried-vanilla', quantity: 1 }, durationSec: 160, craft: 'roast' },
  { id: 'candied-salak', buildingId: 'fruit-kitchen', inputs: [{ itemId: 'salak', quantity: 4 }], output: { itemId: 'candied-salak', quantity: 1 }, durationSec: 100, craft: 'roast' },
  { id: 'fruit-ice', buildingId: 'fruit-kitchen', inputs: [{ itemId: 'rambutan', quantity: 2 }, { itemId: 'mangosteen', quantity: 1 }, { itemId: 'salak', quantity: 1 }], output: { itemId: 'fruit-ice', quantity: 1 }, durationSec: 90, craft: 'turn' },
  { id: 'durian-dodol', buildingId: 'fruit-kitchen', inputs: [{ itemId: 'durian', quantity: 2 }], output: { itemId: 'durian-dodol', quantity: 1 }, durationSec: 180, craft: 'turn' },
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
