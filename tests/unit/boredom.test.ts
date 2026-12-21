import { describe, expect, it } from 'vitest';
import { BUYER, BUYER_KINDS, BUYER_VARIETY_AFTER, askMore, newBuyer, patienceLeftMs, saleOf, type Buyer, type BuyerKind } from '../../src/economy/buyers';
import { sellToBuyer } from '../../src/economy/market';
import { makeByHand } from '../../src/economy/production';
import { createRng } from '../../src/core/rng';
import { DAY_MS } from '../../src/config/environment';
import { getRecipe } from '../../src/config/production';
import { STREAK_EVERY, nextStreak } from '../../src/crafting/minigames';
import { nextHarvestMs, suggestion, waitingOnCrops } from '../../src/guide/advice';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer, type Container } from '../../src/inventory/inventory';
import { validateGameState } from '../../src/persistence/schema';

/** v1.13: less of the same: buyers of different kinds, a perfect streak, and something to do while crops grow. */

const T0 = 1_700_000_000_000;
const MORNING = 400 * DAY_MS + (10 / 24) * DAY_MS;

function bag(items: Record<string, number>, capacity = 12): Container {
  const r = applyDeltas(createContainer(capacity), Object.entries(items).map(([itemId, delta]) => ({ itemId, delta })));
  if (!r.ok) throw new Error(r.error);
  return r.container;
}

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  const v = validateGameState(r.state);
  if (!v.ok) throw new Error(v.errors.join('; '));
  return r.state;
}

const stock = [
  { itemId: 'corn', have: 12, price: 10 },
  { itemId: 'chili', have: 2, price: 14 },
];

const kindOf = (kind: BuyerKind, seed = 3): Buyer => newBuyer(createRng(seed), seed, stock, T0, undefined, { kind })!;

describe('buyers of different kinds', () => {
  it('only ordinary buyers come until the stall is known', () => {
    expect(BUYER_VARIETY_AFTER).toBeGreaterThan(0);
    for (let seed = 1; seed < 80; seed += 1) expect(newBuyer(createRng(seed), seed, stock, T0)!.kind).toBe('regular');
    // The ordinary buyer is the v1.12 buyer: same rules.
    expect(BUYER_KINDS.regular).toMatchObject({ patienceMs: BUYER.patienceMs, tipWithinMs: BUYER.tipWithinMs, refusalsToLeave: BUYER.refusalsToLeave });
  });

  it('once it is, every kind turns up, and the tutorial’s buyer is always an ordinary one', () => {
    const seen = new Set<BuyerKind>();
    for (let seed = 1; seed < 200; seed += 1) seen.add(newBuyer(createRng(seed), seed, stock, T0, undefined, { variety: true })!.kind);
    expect([...seen].sort()).toEqual(['bulk', 'haggler', 'hurried', 'regular']);
    for (let seed = 1; seed < 60; seed += 1) expect(newBuyer(createRng(seed), seed, stock, T0, 'corn', { variety: true })!.kind).toBe('regular');
  });

  it('a buyer in a hurry wants one or two, waits less, and tips well if served fast', () => {
    for (let seed = 1; seed < 40; seed += 1) expect(kindOf('hurried', seed).quantity).toBeLessThanOrEqual(2);
    const b = { ...kindOf('hurried'), offer: 10, quantity: 2 };
    expect(patienceLeftMs(b, T0)).toBe(BUYER_KINDS.hurried.patienceMs);
    expect(BUYER_KINDS.hurried.patienceMs).toBeLessThan(BUYER.patienceMs);
    expect(saleOf(b, T0 + 5_000).tip).toBe(6);
    expect(saleOf(b, T0 + BUYER_KINDS.hurried.tipWithinMs + 1).tip).toBe(0);
    // One refusal and they're gone.
    expect(askMore({ ...b, max: b.offer }).outcome).toBe('left');
  });

  it('a haggler opens low but has room, takes three refusals, and never tips', () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const b = kindOf('haggler', seed);
      expect(b.offer).toBeLessThanOrEqual(Math.round(b.price * 0.72));
      expect(b.max).toBeGreaterThanOrEqual(Math.round(b.price * 1.05));
    }
    let b = { ...kindOf('haggler'), offer: 10, max: 10, price: 10 };
    for (let i = 0; i < 2; i += 1) {
      const r = askMore(b);
      expect(r.outcome).toBe('refused');
      b = r.buyer;
    }
    expect(askMore(b).outcome).toBe('left');
    expect(saleOf(b, T0 + 1).tip).toBe(0);
  });

  it('a bulk buyer wants a lot of what there is plenty of, waits longer, and pays a bonus for the lot', () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const b = kindOf('bulk', seed);
      expect(b.itemId).toBe('corn');
      expect(b.quantity).toBeGreaterThanOrEqual(5);
      expect(b.quantity).toBeLessThanOrEqual(10);
    }
    const b = { ...kindOf('bulk'), offer: 10, quantity: 6 };
    expect(BUYER_KINDS.bulk.patienceMs).toBeGreaterThan(BUYER.patienceMs);
    expect(saleOf(b, T0 + 1)).toEqual({ unit: 10, total: 60, tip: 0, bonus: 9 });
    // Not enough of anything for a bulk buyer: an ordinary one comes instead.
    expect(newBuyer(createRng(4), 4, [{ itemId: 'corn', have: 3, price: 10 }], T0, undefined, { kind: 'bulk' })!.kind).toBe('regular');
  });

  it('the bulk bonus is paid with the sale, in one go', () => {
    const s: GameState = { ...createNewGameState(T0), backpack: bag({ corn: 8 }) };
    const next = ok(sellToBuyer(s, 'corn', 6, 10, 0, 'Pak Harun', undefined, 9));
    expect(next.coins).toBe(s.coins + 69);
    expect(countItem(next.backpack, 'corn')).toBe(2);
    const r = sellToBuyer(s, 'corn', 6, 10, 0, 'Pak Harun', undefined, 9);
    expect(r.ok && r.message).toBe('Pak Harun bought 6 corn in bulk: 69 coins, with a 9-coin bonus.');
    expect(sellToBuyer(s, 'corn', 6, 10, 0, 'Pak Harun', undefined, -1).ok).toBe(false);
  });
});

describe('a perfect streak at the workshop', () => {
  it('every third perfect batch in a row gives one more; anything less starts again', () => {
    expect(STREAK_EVERY).toBe(3);
    let s = { count: 0, bonus: 0 };
    const bonuses: number[] = [];
    for (const q of ['great', 'great', 'great', 'great', 'good', 'great', 'great', 'great'] as const) {
      s = nextStreak(s.count, q);
      bonuses.push(s.bonus);
    }
    expect(bonuses).toEqual([0, 0, 1, 0, 0, 0, 0, 1]);
    expect(nextStreak(5, 'rough')).toEqual({ count: 0, bonus: 0 });
  });

  it('the streak’s extra comes with a perfect batch only', () => {
    const base: GameState = { ...createNewGameState(T0), backpack: bag({ corn: 9 }) };
    const recipe = getRecipe('corn-flour')!;
    const great = makeByHand(base, 'corn-mill', 'corn-flour', 'great', undefined, 1);
    expect(great.ok && great.made).toBe(recipe.output.quantity + 2);
    expect(great.ok && great.message).toContain('Perfect streak!');
    expect(countItem(ok(great).backpack, 'corn-flour')).toBe(recipe.output.quantity + 2);
    const good = makeByHand(base, 'corn-mill', 'corn-flour', 'good', undefined, 1);
    expect(good.ok && good.made).toBe(recipe.output.quantity);
  });
});

describe('while crops grow', () => {
  const growing = (watered: boolean): GameState => {
    const s = createNewGameState(MORNING);
    s.plots = s.plots.map((p) => (p.id === 'plot-0-0' ? { id: p.id, state: { kind: 'planted', cropId: 'cassava', plantedAt: MORNING - 1000, wateredAt: watered ? MORNING - 500 : null, fertilized: false } } : p));
    return s;
  };

  it('knows how long until the next harvest', () => {
    expect(nextHarvestMs(createNewGameState(MORNING), MORNING)).toBeNull();
    const wait = nextHarvestMs(growing(true), MORNING)!;
    expect(wait).toBeGreaterThan(60_000);
  });

  it('says how long the wait is, and offers the livelier things first', () => {
    const s = growing(true);
    expect(waitingOnCrops(s, MORNING)).toBe(true);
    const first = suggestion(s, MORNING, new Set())!;
    expect(first.id).toBe('wait-fish');
    expect(first.text).toMatch(/^Next harvest in about \d+ min\. While crops grow: go fishing/);
    // A thirsty crop comes first: that is not waiting.
    expect(waitingOnCrops(growing(false), MORNING)).toBe(false);
    // Nothing planted: nothing to wait for.
    expect(waitingOnCrops(createNewGameState(MORNING), MORNING)).toBe(false);
  });

  it('suggests making goods and serving buyers when there is something for them', () => {
    const s = { ...growing(true), backpack: bag({ corn: 5, 'seed-corn': 4 }) };
    const said = new Set<string>(['wait-fish']);
    const ids: string[] = [];
    for (let i = 0; i < 8; i++) {
      const next = suggestion(s, MORNING, said);
      if (!next) break;
      ids.push(next.id);
      said.add(next.id);
    }
    expect(ids.slice(0, 2)).toEqual(['wait-make', 'wait-sell']);
    expect(ids).toEqual(expect.arrayContaining(['wait-orders', 'wait-talk', 'wait-chop']));
  });
});
