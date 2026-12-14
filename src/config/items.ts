import { CROPS } from './crops';
import { FISH } from './fishing';

export type ItemKind = 'seed' | 'produce' | 'product' | 'supply' | 'material' | 'fish';

export interface ItemDefinition {
  id: string;
  name: string;
  /** Indonesian name, shown alongside the English one for processed goods. */
  localName?: string;
  kind: ItemKind;
  stackSize: number;
  color: string;
  cropId?: string;
  /** Coins received per item at the market. 0 means the market won’t buy it. */
  sellPrice: number;
  /** Coins per item in the market shop. 0 means it isn’t sold there. */
  buyPrice: number;
}

export const FERTILIZER_ITEM_ID = 'fertilizer';
export const WOOD_ITEM_ID = 'wood';

/** Processed goods made in production buildings (see config/production.ts). */
const PRODUCTS: ReadonlyArray<Pick<ItemDefinition, 'id' | 'name' | 'localName' | 'color' | 'sellPrice'>> = [
  { id: 'corn-flour', name: 'Corn flour', localName: 'Tepung jagung', color: '#f1d98a', sellPrice: 26 },
  { id: 'chili-powder', name: 'Chili powder', localName: 'Bubuk cabai', color: '#b5361e', sellPrice: 38 },
  { id: 'sambal', name: 'Tomato sambal', localName: 'Sambal tomat', color: '#d8482a', sellPrice: 65 },
  { id: 'tomato-sauce', name: 'Tomato sauce', localName: 'Saus tomat', color: '#bf2f1c', sellPrice: 48 },
  { id: 'marning', name: 'Spiced corn crisps', localName: 'Marning jagung', color: '#e3a63a', sellPrice: 42 },
  { id: 'banana-chips', name: 'Banana chips', localName: 'Keripik pisang', color: '#f0cf6a', sellPrice: 46 },
  { id: 'ginger-drink', name: 'Ginger drink', localName: 'Wedang jahe', color: '#c9923a', sellPrice: 62 },
  { id: 'egg', name: 'Egg', localName: 'Telur ayam', color: '#f3e3c3', sellPrice: 16 },
  { id: 'duck-egg', name: 'Duck egg', localName: 'Telur bebek', color: '#cfe3dc', sellPrice: 30 },
  { id: 'goat-milk', name: 'Goat milk', localName: 'Susu kambing', color: '#f7f4ec', sellPrice: 48 },
  // v1.4: milled at the mill, 5 unhulled → 3 milled (about 60%, as in real milling), and
  // about twice the price of gabah, as at a real market.
  { id: 'rice-grain', name: 'Milled rice', localName: 'Beras', color: '#f4efe0', sellPrice: 13 },
  // v1.9: from the region workshops, each worth about one and a half times what goes in.
  { id: 'dried-tea', name: 'Dried tea', localName: 'Teh kering', color: '#6b7a32', sellPrice: 84 },
  { id: 'strawberry-jam', name: 'Strawberry jam', localName: 'Selai stroberi', color: '#c8243a', sellPrice: 72 },
  { id: 'ground-coffee', name: 'Ground coffee', localName: 'Kopi bubuk', color: '#4a2e1c', sellPrice: 98 },
  { id: 'gayo-ground', name: 'Ground Gayo coffee', localName: 'Bubuk kopi Gayo', color: '#3a2216', sellPrice: 175 },
  { id: 'jamu', name: 'Turmeric jamu', localName: 'Jamu kunyit asam', color: '#e2a019', sellPrice: 74 },
  { id: 'spice-mix', name: 'Spice mix', localName: 'Bumbu rempah', color: '#8a4a22', sellPrice: 96 },
  { id: 'dried-vanilla', name: 'Cured vanilla', localName: 'Vanili kering', color: '#3b2414', sellPrice: 175 },
  { id: 'candied-salak', name: 'Candied salak', localName: 'Manisan salak', color: '#b5652e', sellPrice: 74 },
  { id: 'fruit-ice', name: 'Fruit ice', localName: 'Es buah', color: '#e86a8a', sellPrice: 76 },
  { id: 'durian-dodol', name: 'Durian dodol', localName: 'Dodol durian', color: '#8a6a2a', sellPrice: 205 },
];

const items: ItemDefinition[] = [];
for (const c of CROPS) {
  const local = c.localName ? { localName: c.localName } : {};
  items.push({ id: c.id, name: c.harvestName ?? c.displayName, ...local, kind: 'produce', stackSize: 50, color: c.visual.produce, cropId: c.id, sellPrice: c.baseSellPrice, buyPrice: 0 });
  const tree = c.plotType === 'orchard';
  items.push({
    id: c.seed.itemId,
    // Rice is planted out as seedlings (bibit).
    name: tree ? `${c.displayName} sapling` : c.plotType === 'paddy' ? `${c.displayName} seedlings` : `${c.displayName} seeds`,
    kind: 'seed',
    stackSize: 30,
    color: c.visual.foliage,
    cropId: c.id,
    sellPrice: 0,
    // Rare seeds can’t be bought; saplings cost more than seeds.
    buyPrice: c.rare ? 0 : tree ? c.baseSellPrice * 2 : Math.max(2, Math.ceil(c.baseSellPrice * 0.5)),
  });
}
for (const p of PRODUCTS) items.push({ ...p, kind: 'product', stackSize: 30, buyPrice: 0 });
items.push({ id: FERTILIZER_ITEM_ID, name: 'Compost', kind: 'supply', stackSize: 30, color: '#6e4a2c', sellPrice: 3, buyPrice: 10 });
// v1.1 natural materials
items.push({ id: WOOD_ITEM_ID, name: 'Wood', localName: 'Kayu', kind: 'material', stackSize: 50, color: '#9a6b3c', sellPrice: 4, buyPrice: 0 });
items.push({ id: 'fiber', name: 'Fiber', localName: 'Serat', kind: 'material', stackSize: 50, color: '#c8c07a', sellPrice: 2, buyPrice: 0 });
// v1.10: fish, from fishing at the embung and the kali.
for (const f of FISH) items.push({ id: f.id, name: f.name, kind: 'fish', stackSize: 20, color: f.colors.body, sellPrice: f.sellPrice, buyPrice: 0 });

export const ITEMS: readonly ItemDefinition[] = items;
const ITEM_INDEX = new Map(ITEMS.map((i) => [i.id, i]));

export function getItem(id: string): ItemDefinition | undefined {
  return ITEM_INDEX.get(id);
}
