import { SEASONS_SINCE } from './seasons';

/**
 * Daily market prices (v1.4). The usual prices in items.ts stay as they are; what changes is
 * how far a day's price strays from them, following how prices move at a pasar in Indonesia:
 *
 * - Supply and the seasons. When a crop is in season everyone harvests it, the market is full
 *   and the price drops, lowest in the middle of the season (panen raya). Out of season it is
 *   scarce and dearer, dearest in the middle of the other season (paceklik). A crop that bears
 *   all year has no seasonal swing.
 * - How sensitive each kind of goods is. Chili, tomatoes and strawberries are the most volatile
 *   (they keep only days and every farmer harvests at once); rice, corn and tubers are the
 *   steadiest (they keep for months and Bulog buys rice at a floor price); estate crops like
 *   coffee and cloves follow traders and world prices more than the local weather; processed
 *   goods keep, so they swing half as much as what they are made from.
 * - A little day-to-day jitter, and on each day one item that buyers want more of (a hajatan in
 *   the village, a restaurant stocking up): “laris hari ini”.
 *
 * Over a whole year the average stays at the usual price. Seeds, compost, wood and fiber keep
 * fixed prices.
 *
 * The seasonal swings are kept modest on purpose: planted in season a crop gives one more at
 * harvest, and selling it straight away still pays at least as well as planting out of season,
 * even for a well-tended, high-yield crop like rambutan (tests/unit/marketPrices.test.ts).
 * Keeping the harvest in the barn and selling it when it is scarce pays better: that is what a
 * lumbung is for.
 */

export type PriceGroup = 'horticulture' | 'staple' | 'fruit' | 'estate' | 'rhizome' | 'animal';

/** Largest seasonal swing and day-to-day jitter, as fractions of the usual price. */
export const PRICE_SWING: Readonly<Record<PriceGroup, { season: number; daily: number }>> = {
  horticulture: { season: 0.11, daily: 0.08 },
  staple: { season: 0.08, daily: 0.03 },
  fruit: { season: 0.07, daily: 0.05 },
  estate: { season: 0.06, daily: 0.05 },
  rhizome: { season: 0.08, daily: 0.05 },
  animal: { season: 0, daily: 0.05 },
};

/** Which group each harvest belongs to. Rare kinds follow their parents. */
export const PRICE_GROUP: Readonly<Record<string, PriceGroup>> = {
  chili: 'horticulture',
  tomato: 'horticulture',
  strawberry: 'horticulture',
  rice: 'staple',
  corn: 'staple',
  cassava: 'staple',
  'sweet-potato': 'staple',
  pineapple: 'fruit',
  'honey-pineapple': 'fruit',
  banana: 'fruit',
  mango: 'fruit',
  salak: 'fruit',
  rambutan: 'fruit',
  mangosteen: 'fruit',
  durian: 'fruit',
  coconut: 'estate',
  cacao: 'estate',
  tea: 'estate',
  coffee: 'estate',
  'gayo-coffee': 'estate',
  vanilla: 'estate',
  cloves: 'estate',
  nutmeg: 'estate',
  pepper: 'estate',
  ginger: 'rhizome',
  'red-ginger': 'rhizome',
  turmeric: 'rhizome',
  lemongrass: 'rhizome',
  egg: 'animal',
  'duck-egg': 'animal',
  'goat-milk': 'animal',
};

/** Processed goods keep, so they swing this much of what they are made from. */
export const PROCESSED_SEASON_SHARE = 0.5;
export const PROCESSED_DAILY = 0.04;

/** How much more the item of the day fetches. */
export const HOT_ITEM_BONUS = 0.2;

/** A day's price never goes below or above these fractions of the usual price. */
export const PRICE_FLOOR = 0.7;
export const PRICE_CEILING = 1.4;

/** Below this share of the usual price change, the market calls nothing plentiful or scarce. */
export const SEASON_TAG_THRESHOLD = 0.03;

/** Prices began to move with the seasons; before that the market paid the usual prices. */
export const PRICES_SINCE = SEASONS_SINCE;
