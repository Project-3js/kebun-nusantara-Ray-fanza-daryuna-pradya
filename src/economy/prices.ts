import { getCrop } from '../config/crops';
import { DAY_MS } from '../config/environment';
import { ITEMS, getItem } from '../config/items';
import {
  HOT_ITEM_BONUS,
  PRICES_SINCE,
  PRICE_CEILING,
  PRICE_FLOOR,
  PRICE_GROUP,
  PRICE_SWING,
  PROCESSED_DAILY,
  PROCESSED_SEASON_SHARE,
  SEASON_TAG_THRESHOLD,
} from '../config/market';
import { RECIPES } from '../config/production';
import { CROP_SEASON, SEASON_DAYS, type SeasonId } from '../config/seasons';

/**
 * Today's market prices (v1.4): a pure function of the item and the clock, like the weather,
 * so nothing is saved, every reload agrees, and a worker selling during an offline catch-up
 * gets the price of the day it sold on. See config/market.ts for the reasoning.
 */

const CYCLE_DAYS = 2 * SEASON_DAYS;
const FIRST_DAY = Math.floor(PRICES_SINCE / DAY_MS);

function mix(x: number): number {
  let h = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A stable pseudo-random number in [0, 1) for a pair of integers. */
function noise(a: number, b: number): number {
  return mix(a ^ mix((b + 0x9e3779b9) | 0)) / 4294967296;
}

function idHash(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The market day: prices change at midnight on the farm clock. */
export function marketDay(t: number): number {
  return Math.floor(t / DAY_MS);
}

interface PriceProfile {
  /** The season the goods are plentiful in, or null if they are the same all year. */
  season: SeasonId | null;
  seasonSwing: number;
  daily: number;
  key: number;
}

function profileFor(itemId: string): PriceProfile | null {
  const item = getItem(itemId);
  if (!item || item.sellPrice <= 0) return null;
  const group = PRICE_GROUP[itemId];
  if (item.kind === 'produce' && group) {
    const season = CROP_SEASON[itemId] ?? null;
    return { season, seasonSwing: season ? PRICE_SWING[group].season : 0, daily: PRICE_SWING[group].daily, key: idHash(itemId) };
  }
  if (item.kind === 'product') {
    if (group) return { season: null, seasonSwing: 0, daily: PRICE_SWING[group].daily, key: idHash(itemId) };
    // Made from crops: half the seasonal swing of the first ingredient that has a season.
    const recipe = RECIPES.find((r) => r.output.itemId === itemId);
    const source = recipe?.inputs.map((i) => i.itemId).find((id) => CROP_SEASON[id] && PRICE_GROUP[id]);
    const season = source ? CROP_SEASON[source]! : null;
    const swing = source ? PRICE_SWING[PRICE_GROUP[source]!].season * PROCESSED_SEASON_SHARE : 0;
    return { season, seasonSwing: swing, daily: PROCESSED_DAILY, key: idHash(itemId) };
  }
  // Seeds, compost, wood and fiber keep their prices.
  return null;
}

const PROFILES = new Map<string, PriceProfile>();
for (const item of ITEMS) {
  const p = profileFor(item.id);
  if (p) PROFILES.set(item.id, p);
}

/**
 * Goods that can be the day's most wanted: every common harvest and every product. Rare
 * harvests fetch a lot already and are too few to be what buyers ask for.
 */
export const HOT_ITEM_POOL: readonly string[] = ITEMS.filter((i) => PROFILES.has(i.id) && (i.kind === 'product' || (i.kind === 'produce' && !getCrop(i.id)?.rare))).map((i) => i.id);

/** The seasonal part of a day's price, from −swing (panen raya) to +swing (paceklik). */
function seasonEffect(p: PriceProfile, day: number): number {
  if (!p.season || p.seasonSwing === 0) return 0;
  const x = ((((day - FIRST_DAY) % CYCLE_DAYS) + CYCLE_DAYS) % CYCLE_DAYS) + 0.5;
  // The rainy season fills the first half of the cycle, the dry season the second.
  const middle = p.season === 'rainy' ? SEASON_DAYS / 2 : SEASON_DAYS * 1.5;
  return -p.seasonSwing * Math.cos((2 * Math.PI * (x - middle)) / CYCLE_DAYS);
}

/** Day-to-day jitter that drifts rather than jumps: each day leans on the two before it. */
function jitter(p: PriceProfile, day: number): number {
  const h = (d: number) => noise(p.key, d) * 2 - 1;
  return p.daily * (0.5 * h(day) + 0.3 * h(day - 1) + 0.2 * h(day - 2));
}

/** The item buyers want most on the day of t, or null before prices began to move. */
export function hotItemOn(t: number): string | null {
  if (t < PRICES_SINCE || HOT_ITEM_POOL.length === 0) return null;
  const day = marketDay(t);
  return HOT_ITEM_POOL[Math.floor(noise(0x4b65626e, day) * HOT_ITEM_POOL.length)]!;
}

/** Today's price as a fraction of the usual price. */
export function priceFactor(itemId: string, t: number): number {
  const p = PROFILES.get(itemId);
  if (!p || t < PRICES_SINCE) return 1;
  const day = marketDay(t);
  const hot = hotItemOn(t) === itemId ? HOT_ITEM_BONUS : 0;
  return Math.min(PRICE_CEILING, Math.max(PRICE_FLOOR, 1 + seasonEffect(p, day) + jitter(p, day) + hot));
}

/** What the market pays for one today, in whole coins (0 for things it doesn’t buy). */
export function marketPrice(itemId: string, t: number): number {
  const usual = getItem(itemId)?.sellPrice ?? 0;
  if (usual <= 0) return 0;
  return Math.max(1, Math.round(usual * priceFactor(itemId, t)));
}

export interface DayPrice {
  itemId: string;
  price: number;
  usual: number;
  /** The day's most wanted item. */
  hot: boolean;
  /**
   * For a harvest with a season: plentiful in its season, scarce out of it. Only said when the
   * whole-coin price really is lower or higher than usual, so a cheap crop whose swing rounds
   * away is not called scarce at its usual price.
   */
  supply: 'plentiful' | 'scarce' | null;
}

export function dayPrice(itemId: string, t: number): DayPrice {
  const usual = getItem(itemId)?.sellPrice ?? 0;
  const price = marketPrice(itemId, t);
  const p = PROFILES.get(itemId);
  let supply: DayPrice['supply'] = null;
  if (p && t >= PRICES_SINCE && getItem(itemId)?.kind === 'produce') {
    const effect = seasonEffect(p, marketDay(t));
    if (effect <= -SEASON_TAG_THRESHOLD && price < usual) supply = 'plentiful';
    else if (effect >= SEASON_TAG_THRESHOLD && price > usual) supply = 'scarce';
  }
  return { itemId, price, usual, hot: hotItemOn(t) === itemId, supply };
}
