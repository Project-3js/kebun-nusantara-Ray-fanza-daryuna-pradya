import type { RegionId } from './crops';

/** Quest data. Objectives are checked by quests/quests.ts. */

export type Objective =
  | { kind: 'harvest'; count: number; cropId?: string }
  | { kind: 'plant'; count: number }
  | { kind: 'water'; count: number }
  | { kind: 'sell'; count: number }
  | { kind: 'earn'; count: number }
  | { kind: 'store'; count: number }
  | { kind: 'collect'; count: number; itemId?: string }
  | { kind: 'deliver'; count: number }
  | { kind: 'discover'; count: number }
  | { kind: 'forage'; count: number }
  /** v1.10: fish landed (of one kind, if set). */
  | { kind: 'fish'; count: number; fishId?: string }
  | { kind: 'reach-level'; level: number }
  | { kind: 'own-building'; buildingId: string }
  | { kind: 'hire'; count: number }
  | { kind: 'unlock-region'; regionId: RegionId }
  /** Hand over items when claiming (side quests). */
  | { kind: 'bring'; itemId: string; count: number };

export interface QuestReward {
  coins: number;
  xp: number;
  items?: ReadonlyArray<{ itemId: string; quantity: number }>;
}

export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  objective: Objective;
  reward: QuestReward;
}

/**
 * The main story, in order. Each quest only needs things unlocked by the quests and levels
 * before it, so the chain can always be finished.
 */
export const MAIN_QUESTS: readonly QuestDefinition[] = [
  { id: 'main-first-harvest', title: 'A first harvest', description: 'Pak Darto wants to see the field producing. Harvest 3 crops.', objective: { kind: 'harvest', count: 3 }, reward: { coins: 25, xp: 20 } },
  { id: 'main-market-day', title: 'Market day', description: 'Sell 8 items at the market stall.', objective: { kind: 'sell', count: 8 }, reward: { coins: 30, xp: 20 } },
  { id: 'main-lumbung', title: 'Fill the lumbung', description: 'Store 5 items in the barn for leaner days.', objective: { kind: 'store', count: 5 }, reward: { coins: 20, xp: 15 } },
  { id: 'main-millstone', title: 'The millstone turns', description: 'Make 2 products at the mill.', objective: { kind: 'collect', count: 2 }, reward: { coins: 40, xp: 30 } },
  { id: 'main-requests', title: 'Village requests', description: 'Deliver 2 orders from the order board.', objective: { kind: 'deliver', count: 2 }, reward: { coins: 50, xp: 40 } },
  { id: 'main-level-3', title: 'A farmer people know', description: 'Reach level 3.', objective: { kind: 'reach-level', level: 3 }, reward: { coins: 60, xp: 20, items: [{ itemId: 'seed-pineapple', quantity: 3 }] } },
  { id: 'main-extra-hands', title: 'Extra hands', description: 'Hire a worker at the worker hut.', objective: { kind: 'hire', count: 1 }, reward: { coins: 40, xp: 30 } },
  { id: 'main-sambal', title: 'Sambal season', description: 'Build the sambal kitchen.', objective: { kind: 'own-building', buildingId: 'sambal-kitchen' }, reward: { coins: 50, xp: 40 } },
  { id: 'main-pineapple', title: 'Sweet as pineapple', description: 'Harvest 3 pineapples.', objective: { kind: 'harvest', count: 3, cropId: 'pineapple' }, reward: { coins: 80, xp: 60 } },
  // (v1.13: "Secrets of the lowland", discover 2 hidden places, stood here: the places are out
  // of the village and not everyone explores. They are still there to find. Saves: schema 14.)
  { id: 'main-highland', title: 'Up into the hills', description: 'Open the gate to the Highland Plantation (level 5).', objective: { kind: 'unlock-region', regionId: 'highland-plantation' }, reward: { coins: 100, xp: 80, items: [{ itemId: 'seed-tea', quantity: 4 }] } },
  { id: 'main-first-tea', title: 'First flush', description: 'Harvest 5 tea.', objective: { kind: 'harvest', count: 5, cropId: 'tea' }, reward: { coins: 120, xp: 100 } },
  { id: 'main-spice', title: 'The spice road', description: 'Open the gate to the Spice Garden (level 7).', objective: { kind: 'unlock-region', regionId: 'spice-garden' }, reward: { coins: 150, xp: 120, items: [{ itemId: 'seed-ginger', quantity: 4 }, { itemId: 'seed-lemongrass', quantity: 2 }] } },
  { id: 'main-wedang', title: 'Wedang jahe', description: 'Collect 2 ginger drinks from the kitchen.', objective: { kind: 'collect', count: 2, itemId: 'ginger-drink' }, reward: { coins: 160, xp: 140 } },
  { id: 'main-orchard', title: 'The old orchards', description: 'Open the gate to the Fruit Orchard (level 9).', objective: { kind: 'unlock-region', regionId: 'fruit-orchard' }, reward: { coins: 200, xp: 160, items: [{ itemId: 'seed-rambutan', quantity: 2 }] } },
  { id: 'main-king', title: 'King of fruits', description: 'Harvest 2 durians (level 11).', objective: { kind: 'harvest', count: 2, cropId: 'durian' }, reward: { coins: 300, xp: 250 } },
  // v1.9: a workshop in each region (already built ones count at once).
  { id: 'main-tea-house', title: 'Tea in the hills', description: 'Build the tea house in the Highland Plantation.', objective: { kind: 'own-building', buildingId: 'tea-house' }, reward: { coins: 150, xp: 120 } },
  { id: 'main-spice-shed', title: 'Racks in the sun', description: 'Build the spice drying shed in the Spice Garden.', objective: { kind: 'own-building', buildingId: 'spice-shed' }, reward: { coins: 200, xp: 160 } },
  { id: 'main-fruit-kitchen', title: 'Sweet from the orchard', description: 'Build the fruit kitchen in the Fruit Orchard.', objective: { kind: 'own-building', buildingId: 'fruit-kitchen' }, reward: { coins: 250, xp: 200 } },
];

export interface SideQuestDefinition extends QuestDefinition {
  /** The NPC who offers it. */
  giver: string;
  minLevel: number;
  /** Region that must be unlocked first. */
  region: RegionId;
  /** Building that must be owned first. */
  requiresBuilding?: string;
}

export const SIDE_QUESTS: readonly SideQuestDefinition[] = [
  { id: 'side-ijah-tomato', giver: 'mbok-ijah', minLevel: 1, region: 'tropical-lowland', title: 'Tomatoes for the warung', description: 'Mbok Ijah needs 6 tomatoes for her soup.', objective: { kind: 'bring', itemId: 'tomato', count: 6 }, reward: { coins: 40, xp: 25 } },
  { id: 'side-asep-corn', giver: 'kang-asep', minLevel: 1, region: 'tropical-lowland', title: 'Corn for the goats', description: 'Kang Asep asks for 10 corn.', objective: { kind: 'bring', itemId: 'corn', count: 10 }, reward: { coins: 45, xp: 25, items: [{ itemId: 'fertilizer', quantity: 2 }] } },
  // v1.4: rice. Kang Asep fills the village lumbung with gabah; Mbok Ijah cooks with beras.
  { id: 'side-asep-gabah', giver: 'kang-asep', minLevel: 1, region: 'tropical-lowland', title: 'Gabah for the village lumbung', description: 'Kang Asep asks for 10 unhulled rice for the village lumbung.', objective: { kind: 'bring', itemId: 'rice', count: 10 }, reward: { coins: 45, xp: 30, items: [{ itemId: 'fertilizer', quantity: 2 }] } },
  { id: 'side-ijah-beras', giver: 'mbok-ijah', minLevel: 2, region: 'tropical-lowland', title: 'Rice for the warung', description: 'Mbok Ijah needs 6 milled rice. No rice, no meal!', objective: { kind: 'bring', itemId: 'rice-grain', count: 6 }, reward: { coins: 90, xp: 45 } },
  // v1.10: fish for the warung (pecel lele, ikan bakar).
  { id: 'side-ijah-lele', giver: 'mbok-ijah', minLevel: 1, region: 'tropical-lowland', title: 'Pecel lele tonight', description: 'Mbok Ijah wants 3 catfish for pecel lele. They bite at the embung at night.', objective: { kind: 'bring', itemId: 'lele', count: 3 }, reward: { coins: 90, xp: 35 } },
  { id: 'side-asep-mas', giver: 'kang-asep', minLevel: 1, region: 'tropical-lowland', title: 'Ikan bakar for the family', description: 'Kang Asep would like 2 carp from the embung for ikan bakar.', objective: { kind: 'bring', itemId: 'ikan-mas', count: 2 }, reward: { coins: 50, xp: 25 } },
  { id: 'side-asep-forage', giver: 'kang-asep', minLevel: 2, region: 'tropical-lowland', title: 'Living off the land', description: 'Forage wild food 3 times. Kang Asep says the hills are generous.', objective: { kind: 'forage', count: 3 }, reward: { coins: 30, xp: 30 } },
  { id: 'side-ijah-sambal', giver: 'mbok-ijah', minLevel: 2, region: 'tropical-lowland', requiresBuilding: 'sambal-kitchen', title: 'A proper sambal', description: 'Bring Mbok Ijah 2 tomato sambal.', objective: { kind: 'bring', itemId: 'sambal', count: 2 }, reward: { coins: 120, xp: 50 } },
  { id: 'side-ijah-cassava', giver: 'mbok-ijah', minLevel: 3, region: 'tropical-lowland', title: 'Getuk for the festival', description: 'Mbok Ijah needs 6 cassava to make getuk.', objective: { kind: 'bring', itemId: 'cassava', count: 6 }, reward: { coins: 90, xp: 40 } },
  { id: 'side-made-tea', giver: 'pak-made', minLevel: 5, region: 'highland-plantation', title: 'Tea for the pickers', description: 'Pak Made wants 8 tea leaves for the morning brew.', objective: { kind: 'bring', itemId: 'tea', count: 8 }, reward: { coins: 110, xp: 60 } },
  { id: 'side-made-strawberry', giver: 'pak-made', minLevel: 5, region: 'highland-plantation', title: 'Strawberries for the children', description: 'Bring Pak Made 10 strawberries.', objective: { kind: 'bring', itemId: 'strawberry', count: 10 }, reward: { coins: 120, xp: 60 } },
  { id: 'side-wayan-ginger', giver: 'pak-wayan', minLevel: 7, region: 'spice-garden', title: 'Jamu ingredients', description: 'Pak Wayan needs 8 ginger for jamu.', objective: { kind: 'bring', itemId: 'ginger', count: 8 }, reward: { coins: 140, xp: 70 } },
  { id: 'side-wayan-cloves', giver: 'pak-wayan', minLevel: 9, region: 'spice-garden', title: 'The clove harvest', description: 'Bring Pak Wayan 6 cloves.', objective: { kind: 'bring', itemId: 'cloves', count: 6 }, reward: { coins: 220, xp: 100 } },
  { id: 'side-mei-salak', giver: 'ci-mei', minLevel: 9, region: 'fruit-orchard', title: 'Salak for the market', description: 'Ci Mei wants 8 salak.', objective: { kind: 'bring', itemId: 'salak', count: 8 }, reward: { coins: 130, xp: 70 } },
  { id: 'side-mei-rambutan', giver: 'ci-mei', minLevel: 9, region: 'fruit-orchard', title: 'Rambutan season', description: 'Bring Ci Mei 10 rambutan.', objective: { kind: 'bring', itemId: 'rambutan', count: 10 }, reward: { coins: 150, xp: 80 } },
  // v1.9: what the region workshops make, for the villagers who live beside them.
  { id: 'side-made-jam', giver: 'pak-made', minLevel: 5, region: 'highland-plantation', requiresBuilding: 'tea-house', title: 'Jam for the market in town', description: 'Pak Made is going to town. Bring him 3 jars of strawberry jam to sell.', objective: { kind: 'bring', itemId: 'strawberry-jam', count: 3 }, reward: { coins: 260, xp: 110 } },
  { id: 'side-made-dried-tea', giver: 'pak-made', minLevel: 5, region: 'highland-plantation', requiresBuilding: 'tea-house', title: 'Tea for the whole village', description: 'Bring Pak Made 4 packs of dried tea for the village feast.', objective: { kind: 'bring', itemId: 'dried-tea', count: 4 }, reward: { coins: 300, xp: 130 } },
  { id: 'side-made-coffee', giver: 'pak-made', minLevel: 6, region: 'highland-plantation', requiresBuilding: 'tea-house', title: 'Kopi tubruk', description: 'Pak Made likes his coffee strong. Bring him 3 bowls of ground coffee.', objective: { kind: 'bring', itemId: 'ground-coffee', count: 3 }, reward: { coins: 330, xp: 140 } },
  { id: 'side-wayan-jamu', giver: 'pak-wayan', minLevel: 7, region: 'spice-garden', requiresBuilding: 'spice-shed', title: 'Jamu for the pickers', description: 'Hard work makes tired backs. Bring Pak Wayan 3 bottles of jamu.', objective: { kind: 'bring', itemId: 'jamu', count: 3 }, reward: { coins: 260, xp: 120 } },
  { id: 'side-wayan-spice-mix', giver: 'pak-wayan', minLevel: 9, region: 'spice-garden', requiresBuilding: 'spice-shed', title: 'A ship’s cargo', description: 'A trader wants a taste of the islands. Bring Pak Wayan 3 trays of spice mix.', objective: { kind: 'bring', itemId: 'spice-mix', count: 3 }, reward: { coins: 340, xp: 150 } },
  { id: 'side-wayan-vanilla', giver: 'pak-wayan', minLevel: 9, region: 'spice-garden', requiresBuilding: 'spice-shed', title: 'Black gold', description: 'Bring Pak Wayan 2 bundles of cured vanilla.', objective: { kind: 'bring', itemId: 'dried-vanilla', count: 2 }, reward: { coins: 400, xp: 170 } },
  { id: 'side-mei-candied', giver: 'ci-mei', minLevel: 9, region: 'fruit-orchard', requiresBuilding: 'fruit-kitchen', title: 'Manisan for Lebaran', description: 'Ci Mei is filling jars for the holidays. Bring her 3 jars of candied salak.', objective: { kind: 'bring', itemId: 'candied-salak', count: 3 }, reward: { coins: 270, xp: 120 } },
  { id: 'side-mei-fruit-ice', giver: 'ci-mei', minLevel: 10, region: 'fruit-orchard', requiresBuilding: 'fruit-kitchen', title: 'A hot afternoon', description: 'Bring Ci Mei 3 glasses of es buah for her grandchildren.', objective: { kind: 'bring', itemId: 'fruit-ice', count: 3 }, reward: { coins: 300, xp: 140 } },
  { id: 'side-mei-dodol', giver: 'ci-mei', minLevel: 11, region: 'fruit-orchard', requiresBuilding: 'fruit-kitchen', title: 'Dodol for the wedding', description: 'Ci Mei’s niece is getting married. Bring her 2 boxes of durian dodol.', objective: { kind: 'bring', itemId: 'durian-dodol', count: 2 }, reward: { coins: 480, xp: 200 } },
];

/** Daily tasks: small, always possible in the starting farm, and never required. */
export const DAILY_POOL: readonly QuestDefinition[] = [
  { id: 'daily-harvest', title: 'Busy harvest', description: 'Harvest 8 crops.', objective: { kind: 'harvest', count: 8 }, reward: { coins: 30, xp: 20 } },
  { id: 'daily-water', title: 'Watering round', description: 'Water 6 crops.', objective: { kind: 'water', count: 6 }, reward: { coins: 20, xp: 15 } },
  { id: 'daily-plant', title: 'Planting day', description: 'Plant 8 seeds.', objective: { kind: 'plant', count: 8 }, reward: { coins: 20, xp: 15 } },
  { id: 'daily-earn', title: 'Good trade', description: 'Earn 60 coins at the market.', objective: { kind: 'earn', count: 60 }, reward: { coins: 25, xp: 20 } },
  { id: 'daily-deliver', title: 'Neighbourly', description: 'Deliver 1 order.', objective: { kind: 'deliver', count: 1 }, reward: { coins: 30, xp: 25 } },
  { id: 'daily-collect', title: 'Fresh from the mill', description: 'Collect 2 products.', objective: { kind: 'collect', count: 2 }, reward: { coins: 25, xp: 20 } },
  { id: 'daily-forage', title: 'Wild gifts', description: 'Forage 2 times.', objective: { kind: 'forage', count: 2 }, reward: { coins: 20, xp: 15 } },
  { id: 'daily-fish', title: 'Gone fishing', description: 'Catch 3 fish at the embung or the kali.', objective: { kind: 'fish', count: 3 }, reward: { coins: 25, xp: 20 } },
];

export const DAILY_COUNT = 3;
export const MAX_ACTIVE_SIDE_QUESTS = 3;
