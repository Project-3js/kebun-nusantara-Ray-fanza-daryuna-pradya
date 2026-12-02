import type { AnimalHouseLevel, AnimalKind } from './livestock';

/** Everything the player can place: animal houses, decorations, paths and fences. */

export type StructureCategory = 'animal' | 'decoration' | 'path';

export interface StructureDefinition {
  id: string;
  name: string;
  localName?: string;
  category: StructureCategory;
  cost: number;
  unlockLevel: number;
  /** Footprint in 1 m grid cells before rotation. */
  w: number;
  d: number;
  animal?: AnimalKind;
  levels?: readonly AnimalHouseLevel[];
  /** Glows after dark. */
  light?: boolean;
  /** Paths can be walked over; everything else blocks. */
  walkable?: boolean;
  /** Materials used to build it (v1.1), taken from the backpack first, then the barn. */
  materials?: ReadonlyArray<{ itemId: string; quantity: number }>;
}

export const STRUCTURES: readonly StructureDefinition[] = [
  { id: 'chicken-coop', name: 'Chicken coop', localName: 'Kandang ayam', category: 'animal', cost: 120, unlockLevel: 2, w: 3, d: 3, animal: 'chicken', levels: [{ capacity: 3, storageItems: 8, upgradeCost: 150 }, { capacity: 5, storageItems: 12, upgradeCost: 300 }, { capacity: 8, storageItems: 18, upgradeCost: null }] },
  { id: 'duck-pen', name: 'Duck pen', localName: 'Kandang bebek', category: 'animal', cost: 180, unlockLevel: 4, w: 4, d: 3, animal: 'duck', levels: [{ capacity: 3, storageItems: 8, upgradeCost: 200 }, { capacity: 5, storageItems: 12, upgradeCost: 400 }, { capacity: 8, storageItems: 18, upgradeCost: null }] },
  { id: 'goat-shed', name: 'Goat shed', localName: 'Kandang kambing', category: 'animal', cost: 260, unlockLevel: 6, w: 4, d: 4, animal: 'goat', levels: [{ capacity: 2, storageItems: 6, upgradeCost: 250 }, { capacity: 4, storageItems: 10, upgradeCost: 500 }, { capacity: 6, storageItems: 14, upgradeCost: null }] },
  { id: 'torch', name: 'Bamboo torch', localName: 'Obor', category: 'decoration', cost: 25, unlockLevel: 1, w: 1, d: 1, light: true },
  { id: 'flower-bed', name: 'Flower bed', localName: 'Taman bunga', category: 'decoration', cost: 30, unlockLevel: 1, w: 2, d: 1 },
  { id: 'bench', name: 'Bamboo bench', localName: 'Bangku bambu', category: 'decoration', cost: 35, unlockLevel: 1, w: 2, d: 1 },
  { id: 'lantern', name: 'Lantern post', localName: 'Lampion', category: 'decoration', cost: 40, unlockLevel: 2, w: 1, d: 1, light: true },
  { id: 'penjor', name: 'Penjor pole', localName: 'Penjor', category: 'decoration', cost: 30, unlockLevel: 2, w: 1, d: 1 },
  { id: 'saung', name: 'Saung', localName: 'Saung bambu', category: 'decoration', cost: 150, unlockLevel: 3, w: 3, d: 3 },
  { id: 'stone-path', name: 'Stone path', localName: 'Jalan batu', category: 'path', cost: 5, unlockLevel: 1, w: 1, d: 1, walkable: true },
  { id: 'bamboo-fence', name: 'Bamboo fence', localName: 'Pagar bambu', category: 'path', cost: 8, unlockLevel: 1, w: 2, d: 1 },
  // v1.1: built with wood from the woodlot.
  { id: 'log-bench', name: 'Log bench', localName: 'Bangku kayu', category: 'decoration', cost: 10, unlockLevel: 1, w: 2, d: 1, materials: [{ itemId: 'wood', quantity: 4 }] },
  { id: 'wood-fence', name: 'Wooden fence', localName: 'Pagar kayu', category: 'path', cost: 2, unlockLevel: 1, w: 2, d: 1, materials: [{ itemId: 'wood', quantity: 2 }] },
  { id: 'scarecrow', name: 'Scarecrow', localName: 'Orang-orangan sawah', category: 'decoration', cost: 5, unlockLevel: 1, w: 1, d: 1, materials: [{ itemId: 'fiber', quantity: 3 }, { itemId: 'wood', quantity: 1 }] },
];

export function getStructure(id: string): StructureDefinition | undefined {
  return STRUCTURES.find((s) => s.id === id);
}

/** Bigger backpack, bought from the barn panel. */
export const BACKPACK_LEVELS: ReadonlyArray<{ capacity: number; upgradeCost: number | null }> = [
  { capacity: 12, upgradeCost: 150 },
  { capacity: 16, upgradeCost: 400 },
  { capacity: 20, upgradeCost: 800 },
  { capacity: 24, upgradeCost: null },
];
