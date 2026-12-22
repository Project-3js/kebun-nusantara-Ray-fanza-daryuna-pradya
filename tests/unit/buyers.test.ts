import { describe, expect, it } from 'vitest';
import { BUYER, askMore, askStep, buyerMood, buyerWants, canHandOver, middlemanPrice, newBuyer, patienceLeftMs, pickItem, saleOf, unpickItem, type Buyer } from '../../src/economy/buyers';
import { sellToBuyer, sellToMiddleman } from '../../src/economy/market';
import { handMadeAvailability, makeByHand } from '../../src/economy/production';
import { marketPrice } from '../../src/economy/prices';
import { createRng } from '../../src/core/rng';
import { getRecipe } from '../../src/config/production';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer, type Container } from '../../src/inventory/inventory';
import { validateGameState } from '../../src/persistence/schema';

/** v1.12: serving buyers at the stall, the tengkulak, and making by hand. */

const T0 = 1_700_000_000_000;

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

const farmer = (items: Record<string, number>, over: Partial<GameState> = {}): GameState => ({ ...createNewGameState(T0), backpack: bag(items), ...over });

const buyer = (over: Partial<Buyer> = {}): Buyer => ({ id: 1, kind: 'regular', name: 'Bu Sari', look: 0, itemId: 'corn', quantity: 3, price: 10, offer: 9, max: 11, refusals: 0, onScale: 0, arrivedAt: T0, lostMs: 0, line: 'ask', ...over });

describe('a new buyer', () => {
  const stock = [
    { itemId: 'corn', have: 8, price: 6 },
    { itemId: 'seed-corn', have: 5, price: 1 },
    { itemId: 'fertilizer', have: 3, price: 3 },
  ];

  it('asks for something the player has that buyers want (not seeds or compost), within what is there', () => {
    for (let seed = 1; seed < 60; seed += 1) {
      const b = newBuyer(createRng(seed), seed, stock, T0)!;
      expect(b.itemId).toBe('corn');
      expect(b.quantity).toBeGreaterThanOrEqual(1);
      expect(b.quantity).toBeLessThanOrEqual(5);
      expect(b.offer).toBeLessThanOrEqual(b.max);
      expect(b.offer).toBeLessThanOrEqual(b.price);
      expect(b.max).toBeGreaterThanOrEqual(b.price);
    }
    expect(buyerWants('seed-corn')).toBe(false);
    expect(buyerWants('fertilizer')).toBe(false);
    expect(buyerWants('rice-grain')).toBe(true);
  });

  it('none comes when there is nothing to buy; the preferred item is asked for when there', () => {
    expect(newBuyer(createRng(1), 1, [{ itemId: 'seed-corn', have: 5, price: 1 }], T0)).toBeNull();
    const two = [
      { itemId: 'chili', have: 4, price: 9 },
      { itemId: 'corn', have: 2, price: 6 },
    ];
    for (let seed = 1; seed < 20; seed += 1) expect(newBuyer(createRng(seed), seed, two, T0, 'corn')!.itemId).toBe('corn');
  });

  it('never asks for more than the player has', () => {
    for (let seed = 1; seed < 40; seed += 1) expect(newBuyer(createRng(seed), seed, [{ itemId: 'tomato', have: 1, price: 8 }], T0)!.quantity).toBe(1);
  });
});

describe('serving a buyer', () => {
  it('the right item goes on the scale up to the amount asked; a wrong pick costs patience', () => {
    let b = pickItem(buyer(), 'corn');
    b = pickItem(b, 'corn');
    expect(b.onScale).toBe(2);
    expect(canHandOver(b)).toBe(false);
    b = pickItem(b, 'corn');
    expect(canHandOver(b)).toBe(true);
    expect(pickItem(b, 'corn').onScale).toBe(3);
    expect(pickItem(b, 'corn').line).toBe('enough');
    const wrong = pickItem(b, 'chili');
    expect(wrong.line).toBe('wrong');
    expect(patienceLeftMs(wrong, T0)).toBe(BUYER.patienceMs - BUYER.wrongPickMs);
    expect(unpickItem(b).onScale).toBe(2);
    expect(unpickItem(buyer()).onScale).toBe(0);
  });

  it('asking more works while there is room (the face shows it), then is refused, then the buyer leaves', () => {
    let b = buyer({ offer: 9, max: 11, price: 10 });
    expect(askStep(b)).toBe(1);
    expect(buyerMood(b)).toBe('happy');
    let r = askMore(b);
    expect(r.outcome).toBe('agreed');
    b = r.buyer;
    expect(b.offer).toBe(10);
    r = askMore(b);
    b = r.buyer;
    expect(b.offer).toBe(11);
    expect(buyerMood(b)).toBe('unsure');
    r = askMore(b);
    expect(r.outcome).toBe('refused');
    expect(r.buyer.offer).toBe(11);
    expect(buyerMood(r.buyer)).toBe('cross');
    expect(askMore(r.buyer).outcome).toBe('left');
  });

  it('a quick sale earns a tip; a slow one does not', () => {
    const b = buyer({ offer: 10, quantity: 3 });
    expect(saleOf(b, T0 + 5_000)).toEqual({ unit: 10, total: 30, tip: 3, bonus: 0 });
    expect(saleOf(b, T0 + BUYER.tipWithinMs + 1).tip).toBe(0);
    // Wrong picks eat into the time for a tip too.
    expect(saleOf({ ...b, lostMs: BUYER.tipWithinMs }, T0 + 1).tip).toBe(0);
  });

  it('the sale takes the items (backpack first, then the barn) and pays price and tip at once', () => {
    const s = farmer({ corn: 2 }, { warehouse: { level: 1, storage: bag({ corn: 5 }, 16) } });
    const next = ok(sellToBuyer(s, 'corn', 3, 7, 2, 'Bu Sari'));
    expect(countItem(next.backpack, 'corn')).toBe(0);
    expect(countItem(next.warehouse.storage, 'corn')).toBe(4);
    expect(next.coins).toBe(s.coins + 3 * 7 + 2);
    expect(next.stats.sold).toBe(s.stats.sold + 3);
    expect(sellToBuyer(s, 'corn', 8, 7, 0, 'Bu Sari').ok).toBe(false);
    expect(sellToBuyer(s, 'corn', 1, 0, 0, 'Bu Sari').ok).toBe(false);
  });
});

describe('the tengkulak', () => {
  it('pays 70% of the day’s price, rounded down, at least 1', () => {
    expect(middlemanPrice(10)).toBe(7);
    expect(middlemanPrice(6)).toBe(4);
    expect(middlemanPrice(1)).toBe(1);
    expect(middlemanPrice(0)).toBe(0);
  });

  it('buys everything of a kind in one go, for less than the market', () => {
    const s = farmer({ corn: 6 });
    const next = ok(sellToMiddleman(s, 'corn', 6, T0));
    expect(countItem(next.backpack, 'corn')).toBe(0);
    expect(next.coins - s.coins).toBe(6 * middlemanPrice(marketPrice('corn', T0)));
    expect(next.coins - s.coins).toBeLessThan(6 * marketPrice('corn', T0));
  });
});

describe('making by hand', () => {
  const rice = getRecipe('rice-grain')!;

  it('takes the ingredients and puts the product in the backpack at once; a great job makes one extra', () => {
    const s = farmer({ rice: 10 });
    const good = ok(makeByHand(s, 'corn-mill', 'rice-grain', 'good'));
    expect(countItem(good.backpack, 'rice')).toBe(5);
    expect(countItem(good.backpack, 'rice-grain')).toBe(rice.output.quantity);
    expect(good.stats.produced).toBe(s.stats.produced + 1);
    const great = ok(makeByHand(s, 'corn-mill', 'rice-grain', 'great'));
    expect(countItem(great.backpack, 'rice-grain')).toBe(rice.output.quantity + 1);
    const rough = ok(makeByHand(s, 'corn-mill', 'rice-grain', 'rough'));
    expect(countItem(rough.backpack, 'rice-grain')).toBe(rice.output.quantity);
    // The queue is not touched.
    expect(great.buildings.find((b) => b.id === 'corn-mill')!.queue).toEqual([]);
  });

  it('goes to the barn when the backpack is full, and is refused without ingredients or the building', () => {
    const full = farmer({ rice: 6 }, { backpack: bag({ rice: 6, corn: 1, chili: 1, tomato: 1 }, 4), warehouse: { level: 1, storage: bag({}, 16) } });
    const r = makeByHand(full, 'corn-mill', 'rice-grain', 'good');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(countItem(r.state.warehouse.storage, 'rice-grain')).toBe(rice.output.quantity);
      expect(r.message).toMatch(/barn/);
    }
    expect(makeByHand(farmer({ rice: 2 }), 'corn-mill', 'rice-grain', 'good').ok).toBe(false);
    expect(makeByHand(farmer({ chili: 4, tomato: 4 }), 'sambal-kitchen', 'sambal', 'good').ok).toBe(false);
    expect(handMadeAvailability(farmer({ chili: 4, tomato: 4 }), 'sambal-kitchen', getRecipe('sambal')!).ok).toBe(false);
    expect(makeByHand(farmer({ rice: 10 }), 'sambal-kitchen', 'rice-grain', 'good').ok).toBe(false);
  });

  it('can be made by hand even with the queue full', () => {
    let s = farmer({ corn: 12 });
    const mill = s.buildings.find((b) => b.id === 'corn-mill')!;
    s = { ...s, buildings: s.buildings.map((b) => (b.id === 'corn-mill' ? { ...mill, queue: [{ id: 'job-1', recipeId: 'corn-flour', startedAt: T0, blockedAt: null, durationMs: 60_000 }, { id: 'job-2', recipeId: 'corn-flour', startedAt: null, blockedAt: null, durationMs: 60_000 }] } : b)) };
    expect(handMadeAvailability(s, 'corn-mill', getRecipe('corn-flour')!).ok).toBe(true);
    expect(ok(makeByHand(s, 'corn-mill', 'corn-flour', 'good')).buildings.find((b) => b.id === 'corn-mill')!.queue).toHaveLength(2);
  });
});
