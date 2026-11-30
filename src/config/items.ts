import { CROPS } from './crops';

export type ItemKind = 'seed' | 'produce' | 'supply';

export interface ItemDefinition {
  id: string;
  name: string;
  kind: ItemKind;
  stackSize: number;
  color: string;
  cropId?: string;
}

export const FERTILIZER_ITEM_ID = 'fertilizer';

const items: ItemDefinition[] = [];
for (const c of CROPS) {
  items.push({ id: c.id, name: c.displayName, kind: 'produce', stackSize: 50, color: c.visual.produce, cropId: c.id });
  items.push({ id: c.seed.itemId, name: `${c.displayName} seeds`, kind: 'seed', stackSize: 30, color: c.visual.foliage, cropId: c.id });
}
items.push({ id: FERTILIZER_ITEM_ID, name: 'Compost', kind: 'supply', stackSize: 30, color: '#6e4a2c' });

export const ITEMS: readonly ItemDefinition[] = items;
const ITEM_INDEX = new Map(ITEMS.map((i) => [i.id, i]));

export function getItem(id: string): ItemDefinition | undefined {
  return ITEM_INDEX.get(id);
}
