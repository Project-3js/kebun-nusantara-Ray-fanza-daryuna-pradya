import { describe, expect, it } from 'vitest';
import { CROPS, getCrop } from '../../src/config/crops';
import { DAY_MS } from '../../src/config/environment';
import { ITEMS, getItem } from '../../src/config/items';
import { HOT_ITEM_BONUS, PRICES_SINCE, PRICE_CEILING, PRICE_FLOOR, PRICE_GROUP } from '../../src/config/market';
import { CROP_SEASON, SEASON_DAYS, SEASON_YIELD_BONUS } from '../../src/config/seasons';
import { sellItem, sellableItems } from '../../src/economy/market';
import { HOT_ITEM_POOL, dayPrice, hotItemOn, marketDay, marketPrice, priceFactor } from '../../src/economy/prices';
import { seasonAt } from '../../src/environment/environment';
import { createNewGameState } from '../../src/game/state';
import { createContainer } from '../../src/inventory/inventory';

const DAYS = 400; // twenty rainy and twenty dry seasons
const noon = (day: number) => PRICES_SINCE + day * DAY_MS + DAY_MS / 2;
const priced = ITEMS.filter((i) => i.sellPrice > 0);
const moving = priced.filter((i) => i.kind === 'produce' || i.kind === 'product');

/** Mean of a day's price factor over the days of one kind of season, over many seasons. */
function meanFactor(itemId: string, season: 'rainy' | 'dry' | 'all'): number {
  let sum = 0;
  let n = 0;
  for (let d = 0; d < DAYS; d++) {
    const t = noon(d);
    if (season !== 'all' && seasonAt(t).id !== season) continue;
    sum += priceFactor(itemId, t);
    n++;
  }
  return sum / n;
}

describe('daily market prices (v1.4)', () => {
  it('keep the usual prices from items.ts; before prices began to move, the market paid exactly those', () => {
    for (const i of priced) {
      expect(marketPrice(i.id, PRICES_SINCE - 1), i.id).toBe(i.sellPrice);
      expect(dayPrice(i.id, PRICES_SINCE - DAY_MS)).toMatchObject({ price: i.sellPrice, usual: i.sellPrice, hot: false, supply: null });
    }
    expect(hotItemOn(PRICES_SINCE - 1)).toBeNull();
    // Unsellable things stay unsellable.
    expect(marketPrice('seed-corn', noon(3))).toBe(0);
  });

  it('change once a day, at midnight on the farm clock, and are the same on every reload', () => {
    const t = noon(7);
    expect(marketDay(t)).toBe(marketDay(t - DAY_MS / 2));
    for (const i of moving) {
      expect(marketPrice(i.id, t)).toBe(marketPrice(i.id, t - DAY_MS / 2 + 1));
      expect(marketPrice(i.id, t)).toBe(marketPrice(i.id, t + DAY_MS / 2 - 1));
    }
    // Over a season most goods change price at least once.
    const changed = moving.filter((i) => new Set(Array.from({ length: SEASON_DAYS }, (_, d) => marketPrice(i.id, noon(d)))).size > 1);
    expect(changed.length).toBeGreaterThan(moving.length * 0.8);
  });

  it('stay within 70% and 140% of the usual price; seeds, compost, wood and fiber never move', () => {
    for (let d = 0; d < DAYS; d++) {
      for (const i of priced) {
        const f = priceFactor(i.id, noon(d));
        expect(f, `${i.id} day ${d}`).toBeGreaterThanOrEqual(PRICE_FLOOR);
        expect(f, `${i.id} day ${d}`).toBeLessThanOrEqual(PRICE_CEILING);
        if (i.kind !== 'produce' && i.kind !== 'product') expect(f, i.id).toBe(1);
      }
    }
  });

  it('average out at the usual price over the year', () => {
    for (const i of moving) {
      expect(Math.abs(meanFactor(i.id, 'all') - 1), i.id).toBeLessThan(0.03);
      let sum = 0;
      for (let d = 0; d < DAYS; d++) sum += marketPrice(i.id, noon(d));
      expect(Math.abs(sum / DAYS - i.sellPrice), i.id).toBeLessThan(Math.max(0.5, i.sellPrice * 0.04));
    }
  });

  it('a harvest is cheap in its own season (plentiful) and dear out of it (scarce), as at a pasar', () => {
    // Chili, a dry-season crop, is dear in the rains; rice, a rainy-season crop, the other way round.
    expect(meanFactor('chili', 'rainy')).toBeGreaterThan(1.05);
    expect(meanFactor('chili', 'dry')).toBeLessThan(0.95);
    expect(meanFactor('rice', 'rainy')).toBeLessThan(0.97);
    expect(meanFactor('rice', 'dry')).toBeGreaterThan(1.03);
    // Chili swings more than rice (rice keeps; Bulog buys it at a floor price).
    expect(meanFactor('chili', 'rainy') - meanFactor('chili', 'dry')).toBeGreaterThan(meanFactor('rice', 'dry') - meanFactor('rice', 'rainy'));
    // All-year crops and eggs have no seasonal swing.
    for (const id of ['banana', 'coconut', 'egg']) expect(Math.abs(meanFactor(id, 'rainy') - meanFactor(id, 'dry')), id).toBeLessThan(0.02);
    // Processed goods keep, so they swing less than what they are made from.
    expect(meanFactor('sambal', 'rainy') - meanFactor('sambal', 'dry')).toBeLessThan(meanFactor('chili', 'rainy') - meanFactor('chili', 'dry'));
    expect(meanFactor('sambal', 'rainy')).toBeGreaterThan(meanFactor('sambal', 'dry'));
    expect(meanFactor('rice-grain', 'dry') - meanFactor('rice-grain', 'rainy')).toBeLessThan(meanFactor('rice', 'dry') - meanFactor('rice', 'rainy'));
    // The tags say so in the middle of a season, when the price really is higher or lower.
    const midRains = noon(SEASON_DAYS / 2);
    expect(dayPrice('chili', midRains).supply).toBe('scarce');
    expect(dayPrice('durian', midRains).supply).toBe('plentiful');
    expect(dayPrice('banana', midRains).supply).toBeNull();
    expect(dayPrice('sambal', midRains).supply).toBeNull();
    for (let d = 0; d < DAYS; d++) {
      for (const i of moving) {
        const p = dayPrice(i.id, noon(d));
        if (p.supply === 'scarce') expect(p.price, `${i.id} day ${d}`).toBeGreaterThan(p.usual);
        if (p.supply === 'plentiful') expect(p.price, `${i.id} day ${d}`).toBeLessThan(p.usual);
        // Never scarce in its own season, never plentiful out of it.
        if (p.supply) expect(p.supply === 'plentiful', `${i.id} day ${d}`).toBe(seasonAt(noon(d)).id === CROP_SEASON[i.id]);
      }
    }
  });

  it('every seasonal harvest has a price group, and the rare kinds follow their parents', () => {
    for (const c of CROPS) expect(PRICE_GROUP[c.id], c.id).toBeDefined();
    expect(PRICE_GROUP['honey-pineapple']).toBe(PRICE_GROUP.pineapple);
    expect(PRICE_GROUP['gayo-coffee']).toBe(PRICE_GROUP.coffee);
    expect(PRICE_GROUP['red-ginger']).toBe(PRICE_GROUP.ginger);
  });

  it('drift from day to day rather than jump, except on the day an item is most wanted', () => {
    for (const i of moving) {
      for (let d = 1; d < DAYS; d++) {
        if (hotItemOn(noon(d)) === i.id || hotItemOn(noon(d - 1)) === i.id) continue;
        expect(Math.abs(priceFactor(i.id, noon(d)) - priceFactor(i.id, noon(d - 1))), `${i.id} day ${d}`).toBeLessThan(0.13);
      }
    }
  });

  it('one common item is most wanted each day, and it fetches more', () => {
    expect(HOT_ITEM_POOL.length).toBeGreaterThan(20);
    for (const id of HOT_ITEM_POOL) {
      const item = getItem(id)!;
      expect(item.kind === 'produce' || item.kind === 'product', id).toBe(true);
      expect(getCrop(id)?.rare ?? false, id).toBe(false);
    }
    const seen = new Set<string>();
    for (let d = 0; d < 2000; d++) {
      const hot = hotItemOn(noon(d))!;
      seen.add(hot);
      expect(dayPrice(hot, noon(d)).hot).toBe(true);
    }
    // Over a few years every item has its day.
    expect(seen.size).toBe(HOT_ITEM_POOL.length);
    // The day's item fetches more than on the days around it.
    const d = Array.from({ length: DAYS }, (_, k) => k).find((k) => hotItemOn(noon(k)) === 'chili')!;
    expect(priceFactor('chili', noon(d))).toBeGreaterThan(priceFactor('chili', noon(d - 1)) + HOT_ITEM_BONUS / 2);
  });

  it('planting in season and selling at once still pays at least as well as planting out of season', () => {
    for (const [id, season] of Object.entries(CROP_SEASON)) {
      const crop = getCrop(id)!;
      // Watered and composted: the biggest usual harvest, where one more counts least.
      const usual = crop.baseYield + crop.care.wateredYieldBonus + crop.care.fertilizedYieldBonus;
      const other = season === 'rainy' ? 'dry' : 'rainy';
      expect((usual + SEASON_YIELD_BONUS) * meanFactor(id, season), id).toBeGreaterThanOrEqual(usual * meanFactor(id, other));
      // Keeping it in the barn and selling it out of season pays better still.
      expect(meanFactor(id, other), id).toBeGreaterThan(meanFactor(id, season));
    }
  });

  it('nothing the shop sells can be sold back for more than it costs', () => {
    for (const i of ITEMS.filter((x) => (x.buyPrice ?? 0) > 0 && x.sellPrice > 0)) {
      for (let d = 0; d < DAYS; d++) expect(marketPrice(i.id, noon(d)), i.id).toBeLessThan(i.buyPrice!);
    }
  });

  it('the market stall sells at today’s price and lists it with the usual one', () => {
    const t = noon(SEASON_DAYS / 2);
    const s = { ...createNewGameState(t), backpack: createContainer(12, [{ itemId: 'chili', quantity: 4 }]) };
    const row = sellableItems(s, t).find((r) => r.itemId === 'chili')!;
    expect(row).toMatchObject({ price: marketPrice('chili', t), usual: getItem('chili')!.sellPrice, supply: 'scarce' });
    const sold = sellItem(s, 'chili', 4, t);
    expect(sold.ok && sold.state.coins - s.coins).toBe(4 * marketPrice('chili', t));
  });
});
