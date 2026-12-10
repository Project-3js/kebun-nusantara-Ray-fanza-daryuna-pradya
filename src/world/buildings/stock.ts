import { getItem } from '../../config/items';
import { getRecipe } from '../../config/production';
import { summarize, type Container } from '../../inventory/inventory';

/**
 * What the rooms show of the game (v1.5), as pure functions so they can be tested: the barn
 * fills as the lumbung fills, the mill has sacks waiting by the hopper and the finished
 * sacks by the outlet, the kitchen's shelf holds the jars and bottles waiting to be
 * collected, and the hut has a place on a bale-bale for every worker who is resting.
 */

export const BARN_SLOTS = { sacks: 12, corn: 8, baskets: 8 } as const;

export interface Basket {
  itemId: string;
  color: string;
  /** How full the basket looks, 0.35 to 1. */
  fill: number;
}

export interface BarnStock {
  /** Sacks of gabah (brown jute). */
  gabahSacks: number;
  /** Sacks of beras (white). */
  berasSacks: number;
  /** Bunches of corn hung on the wall. */
  corn: number;
  /** One basket per other kind of item, the most plentiful first. */
  baskets: Basket[];
}

/** Items per sack and per bunch of corn: a sack shows for every few, so a little shows too. */
export const PER_SACK = 5;
export const PER_CORN_BUNCH = 3;

export function barnStock(storage: Container): BarnStock {
  const totals = summarize(storage);
  const count = (id: string): number => totals.find((s) => s.itemId === id)?.quantity ?? 0;
  const gabah = Math.min(BARN_SLOTS.sacks, Math.ceil(count('rice') / PER_SACK));
  const beras = Math.min(BARN_SLOTS.sacks - gabah, Math.ceil(count('rice-grain') / PER_SACK));
  const corn = Math.min(BARN_SLOTS.corn, Math.ceil(count('corn') / PER_CORN_BUNCH));
  const baskets = totals
    .filter((s) => s.itemId !== 'rice' && s.itemId !== 'rice-grain' && s.itemId !== 'corn' && s.quantity > 0)
    .sort((a, b) => b.quantity - a.quantity || a.itemId.localeCompare(b.itemId))
    .slice(0, BARN_SLOTS.baskets)
    .map((s) => ({ itemId: s.itemId, color: getItem(s.itemId)?.color ?? '#999999', fill: basketFill(s.quantity) }));
  return { gabahSacks: gabah, berasSacks: beras, corn, baskets };
}

export function basketFill(quantity: number): number {
  return Math.min(1, 0.35 + quantity / 30);
}

export const MILL_SLOTS = { waiting: 4, done: 6 } as const;

export interface MillStock {
  /** Sacks waiting by the hopper: one per job in the queue (its ingredients). */
  waiting: string[];
  /** Finished sacks by the outlet: one per item waiting to be collected, by colour. */
  done: string[];
}

/** Sack colours for what goes into and comes out of the mill. */
export function sackColour(itemId: string): string {
  if (itemId === 'rice') return '#b08a52';
  if (itemId === 'rice-grain') return '#f1ece0';
  if (itemId === 'corn-flour') return '#efe3b8';
  return getItem(itemId)?.color ?? '#b08a52';
}

export function millStock(building: { queue: ReadonlyArray<{ recipeId: string }>; storage: Container }): MillStock {
  const waiting = building.queue.slice(0, MILL_SLOTS.waiting).map((job) => sackColour(getRecipe(job.recipeId)?.inputs[0]?.itemId ?? 'rice'));
  const done: string[] = [];
  for (const s of summarize(building.storage)) for (let i = 0; i < s.quantity && done.length < MILL_SLOTS.done; i++) done.push(sackColour(s.itemId));
  return { waiting, done };
}

export const KITCHEN_SLOTS = 12;

export interface ShelfItem {
  shape: 'jar' | 'bottle';
  color: string;
}

/** Sauces and drinks go in bottles; sambal, crisps and chips in jars. */
export function kitchenShelf(storage: Container): ShelfItem[] {
  const out: ShelfItem[] = [];
  for (const s of summarize(storage)) {
    const shape = s.itemId === 'tomato-sauce' || s.itemId === 'ginger-drink' ? 'bottle' : 'jar';
    const color = getItem(s.itemId)?.color ?? '#cc6633';
    for (let i = 0; i < s.quantity && out.length < KITCHEN_SLOTS; i++) out.push({ shape, color });
  }
  return out;
}
