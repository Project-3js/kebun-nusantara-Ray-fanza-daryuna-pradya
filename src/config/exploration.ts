import type { RegionId } from './crops';

export interface DiscoverySpot {
  id: string;
  name: string;
  description: string;
  region: RegionId;
  x: number;
  z: number;
  prop: 'shrine' | 'chest' | 'lookout' | 'waterfall' | 'hut' | 'rack' | 'well' | 'old-tree';
  reward: { coins: number; xp: number; items: ReadonlyArray<{ itemId: string; quantity: number }> };
}

/** One-time discoveries. Rare seeds come from here and nowhere else. */
export const DISCOVERIES: readonly DiscoverySpot[] = [
  { id: 'old-shrine', name: 'Old banyan shrine', description: 'Offerings of flowers under a great banyan. Someone left seeds wrapped in a banana leaf.', region: 'tropical-lowland', x: -34, z: -22, prop: 'shrine', reward: { coins: 0, xp: 25, items: [{ itemId: 'seed-honey-pineapple', quantity: 4 }] } },
  { id: 'pond-chest', name: 'Chest by the pond', description: 'A forgotten wooden chest half hidden in the reeds.', region: 'tropical-lowland', x: 26, z: 22, prop: 'chest', reward: { coins: 120, xp: 25, items: [] } },
  { id: 'hill-lookout', name: 'Hilltop lookout', description: 'From here you can see the whole valley and the volcano beyond.', region: 'tropical-lowland', x: -24, z: 36, prop: 'lookout', reward: { coins: 20, xp: 40, items: [{ itemId: 'fertilizer', quantity: 3 }] } },
  { id: 'tea-waterfall', name: 'Waterfall shrine', description: 'A small shrine by a waterfall. Coffee cherries grow wild here.', region: 'highland-plantation', x: -14, z: -118, prop: 'waterfall', reward: { coins: 0, xp: 40, items: [{ itemId: 'seed-gayo-coffee', quantity: 4 }] } },
  { id: 'pickers-hut', name: 'Abandoned pickers’ hut', description: 'Old baskets and a tin of coins on the shelf.', region: 'highland-plantation', x: 15, z: -96, prop: 'hut', reward: { coins: 150, xp: 30, items: [] } },
  { id: 'drying-rack', name: 'Old drying rack', description: 'A rack of sun-dried rhizomes. A few red ginger roots are still good to plant.', region: 'spice-garden', x: -118, z: 16, prop: 'rack', reward: { coins: 0, xp: 40, items: [{ itemId: 'seed-red-ginger', quantity: 4 }] } },
  { id: 'spice-well', name: 'Overgrown well', description: 'Vines cover an old stone well. Rich compost has gathered around it.', region: 'spice-garden', x: -96, z: -8, prop: 'well', reward: { coins: 40, xp: 30, items: [{ itemId: 'fertilizer', quantity: 6 }] } },
  { id: 'ancient-durian', name: 'Ancient durian tree', description: 'A giant tree older than the village. Seedlings sprout at its roots.', region: 'fruit-orchard', x: 118, z: 16, prop: 'old-tree', reward: { coins: 0, xp: 50, items: [{ itemId: 'seed-durian', quantity: 2 }] } },
];

export interface ForageSpot {
  id: string;
  name: string;
  region: RegionId;
  x: number;
  z: number;
  itemId: string;
  quantity: number;
  /** Time until the patch can be foraged again. */
  regrowMs: number;
}

export const FORAGE_SPOTS: readonly ForageSpot[] = [
  { id: 'wild-chili', name: 'Wild chili patch', region: 'tropical-lowland', x: -22, z: 14, itemId: 'chili', quantity: 3, regrowMs: 10 * 60_000 },
  { id: 'fallen-coconuts', name: 'Fallen coconuts', region: 'tropical-lowland', x: 22, z: -16, itemId: 'coconut', quantity: 2, regrowMs: 15 * 60_000 },
  { id: 'wild-strawberries', name: 'Wild strawberries', region: 'highland-plantation', x: 12, z: -118, itemId: 'strawberry', quantity: 3, regrowMs: 12 * 60_000 },
  { id: 'wild-ginger', name: 'Wild ginger', region: 'spice-garden', x: -112, z: -6, itemId: 'ginger', quantity: 2, regrowMs: 15 * 60_000 },
  { id: 'fallen-salak', name: 'Salak under the palms', region: 'fruit-orchard', x: 100, z: 18, itemId: 'salak', quantity: 3, regrowMs: 15 * 60_000 },
];
