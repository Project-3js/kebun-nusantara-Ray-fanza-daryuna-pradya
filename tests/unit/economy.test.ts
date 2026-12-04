import { describe, expect, it } from 'vitest';
import { ORDERS, STARTING_COINS, WAREHOUSE_LEVELS } from '../../src/config/economy';
import { ITEMS, getItem } from '../../src/config/items';
import { BUILDINGS, RECIPES, getRecipe } from '../../src/config/production';
import { buyItem, sellItem, sellableItems, shopItems } from '../../src/economy/market';
import { deliverOrder, discardOrder, generateOrder, orderableItems, refreshOrders } from '../../src/economy/orders';
import { moveItems, storeHarvest, upgradeWarehouse } from '../../src/economy/warehouse';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer, type Container } from '../../src/inventory/inventory';
import { validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;

function bag(items: Record<string, number>, capacity = 12): Container {
  const r = applyDeltas(createContainer(capacity), Object.entries(items).map(([itemId, delta]) => ({ itemId, delta })));
  if (!r.ok) throw new Error(r.error);
  return r.container;
}

function state(over: Partial<GameState> = {}): GameState {
  return { ...createNewGameState(T0), ...over };
}

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  expect(validateGameState(r.state).ok).toBe(true);
  return r.state;
}

describe('catalog for the economy', () => {
  it('prices every produce and product, and never sells seeds back', () => {
    for (const i of ITEMS) {
      if (i.kind === 'produce' || i.kind === 'product') expect(i.sellPrice, i.id).toBeGreaterThan(0);
      if (i.kind === 'seed') expect(i.sellPrice).toBe(0);
    }
  });

  it('makes every recipe worth more than its ingredients and references real items', () => {
    for (const r of RECIPES) {
      const inputValue = r.inputs.reduce((n, i) => n + getItem(i.itemId)!.sellPrice * i.quantity, 0);
      expect(getItem(r.output.itemId)?.kind).toBe('product');
      expect(getItem(r.output.itemId)!.sellPrice * r.output.quantity).toBeGreaterThan(inputValue);
      expect(BUILDINGS.some((b) => b.id === r.buildingId)).toBe(true);
    }
  });

  it('gives each building strictly growing levels', () => {
    for (const b of BUILDINGS) {
      b.levels.forEach((l, i) => {
        const prev = b.levels[i - 1];
        if (prev) {
          expect(l.queueSlots).toBeGreaterThanOrEqual(prev.queueSlots);
          expect(l.storageItems).toBeGreaterThan(prev.storageItems);
        }
      });
      expect(b.levels.at(-1)!.upgradeCost).toBeNull();
    }
  });
});

describe('market', () => {
  it('sells from the backpack first, then the barn, and pays in the same step', () => {
    const s = state({ backpack: bag({ corn: 3 }), warehouse: { level: 1, storage: bag({ corn: 4 }, 16) } });
    const next = ok(sellItem(s, 'corn', 5, T0));
    expect(countItem(next.backpack, 'corn')).toBe(0);
    expect(countItem(next.warehouse.storage, 'corn')).toBe(2);
    expect(next.coins).toBe(STARTING_COINS + 5 * getItem('corn')!.sellPrice);
    expect(next.stats.sold).toBe(5);
  });

  it('refuses to sell more than the player has, or unsellable items, changing nothing', () => {
    const s = state({ backpack: bag({ corn: 3, 'seed-corn': 4 }) });
    expect(sellItem(s, 'corn', 4, T0).ok).toBe(false);
    expect(sellItem(s, 'seed-corn', 1, T0).ok).toBe(false);
    expect(sellItem(s, 'corn', 0, T0).ok).toBe(false);
    expect(sellItem(s, 'corn', -2, T0).ok).toBe(false);
    expect(s.coins).toBe(STARTING_COINS);
  });

  it('lists only items that sell', () => {
    const s = state({ backpack: bag({ corn: 3, 'seed-corn': 4 }) });
    expect(sellableItems(s, T0).map((v) => v.itemId)).toEqual(['corn']);
  });

  it('sells seeds for crops the player can grow at their level, plus compost', () => {
    expect(shopItems(createNewGameState(T0)).map((v) => v.itemId).sort()).toEqual(['fertilizer', 'seed-chili', 'seed-corn', 'seed-rice', 'seed-tomato']);
  });

  it('buys into the backpack, falls back to the barn, and never overdraws', () => {
    const s = state({ coins: 20 });
    const bought = ok(buyItem(s, 'seed-corn', 2));
    expect(bought.coins).toBe(20 - 2 * getItem('seed-corn')!.buyPrice);
    expect(buyItem(state({ coins: 2 }), 'seed-tomato', 1).ok).toBe(false);
    const fullBackpack = state({ coins: 100, backpack: createContainer(12, Array.from({ length: 12 }, () => ({ itemId: 'corn', quantity: 50 }))) });
    const toBarn = ok(buyItem(fullBackpack, 'seed-corn', 1));
    expect(countItem(toBarn.warehouse.storage, 'seed-corn')).toBe(1);
    expect(buyItem(state(), 'seed-durian', 1).ok).toBe(false);
  });
});

describe('barn', () => {
  it('moves items both ways and refuses impossible moves without changes', () => {
    const s = state({ backpack: bag({ corn: 10 }) });
    const stored = ok(moveItems(s, 'corn', 6, 'backpack', 'warehouse'));
    expect(countItem(stored.backpack, 'corn')).toBe(4);
    expect(countItem(stored.warehouse.storage, 'corn')).toBe(6);
    expect(moveItems(stored, 'corn', 7, 'warehouse', 'backpack').ok).toBe(false);
    const back = ok(moveItems(stored, 'corn', 6, 'warehouse', 'backpack'));
    expect(countItem(back.backpack, 'corn')).toBe(10);
  });

  it('stores all harvest but keeps seeds and compost in the backpack', () => {
    const s = state({ backpack: bag({ corn: 5, tomato: 2, 'seed-corn': 3, fertilizer: 2 }) });
    const next = ok(storeHarvest(s));
    expect(next.backpack.stacks.map((x) => x.itemId).sort()).toEqual(['fertilizer', 'seed-corn']);
    expect(countItem(next.warehouse.storage, 'corn')).toBe(5);
  });

  it('stores what fits when the barn is nearly full, keeping the rest', () => {
    // A level-1 barn (16 slots) with 15 slots already used: only one slot is free.
    const nearlyFull = createContainer(WAREHOUSE_LEVELS[0]!.capacity, Array.from({ length: 15 }, () => ({ itemId: 'chili', quantity: 50 })));
    const s = state({ backpack: bag({ corn: 60, tomato: 5 }), warehouse: { level: 1, storage: nearlyFull } });
    const next = ok(storeHarvest(s));
    expect(countItem(next.backpack, 'corn') + countItem(next.warehouse.storage, 'corn')).toBe(60);
    expect(countItem(next.backpack, 'tomato') + countItem(next.warehouse.storage, 'tomato')).toBe(5);
    expect(next.warehouse.storage.stacks).toHaveLength(16);
    expect(countItem(next.warehouse.storage, 'corn')).toBe(50);
  });

  it('upgrades capacity, keeps contents and charges coins', () => {
    const s = state({ coins: 1000, warehouse: { level: 1, storage: bag({ corn: 30, chili: 4 }, WAREHOUSE_LEVELS[0]!.capacity) } });
    const up = ok(upgradeWarehouse(s));
    expect(up.warehouse.level).toBe(2);
    expect(up.warehouse.storage.capacity).toBe(WAREHOUSE_LEVELS[1]!.capacity);
    expect(up.warehouse.storage.stacks).toEqual(s.warehouse.storage.stacks);
    expect(up.coins).toBe(1000 - WAREHOUSE_LEVELS[0]!.upgradeCost!);
    expect(upgradeWarehouse(state({ coins: 10 })).ok).toBe(false);
  });
});

describe('order board', () => {
  it('fills the board when refill times are due, deterministically', () => {
    const s = refreshOrders(createNewGameState(T0), T0);
    expect(s.orders.active).toHaveLength(ORDERS.slots);
    expect(s.orders.refillAt).toEqual([]);
    expect(refreshOrders(createNewGameState(T0), T0)).toEqual(s);
    expect(refreshOrders(s, T0 + 999_999)).toBe(s);
  });

  it('only asks for items the player can obtain right now', () => {
    const base = createNewGameState(T0);
    const growable = new Set(['corn', 'chili', 'tomato', 'rice']);
    // v1.4: rice from the paddies, and beras from the mill.
    expect(new Set(orderableItems(base))).toEqual(new Set(['corn', 'chili', 'tomato', 'rice', 'corn-flour', 'chili-powder', 'rice-grain']));
    const withKitchen = { ...base, buildings: base.buildings.map((b) => ({ ...b, owned: true })) };
    const pool = orderableItems(withKitchen);
    for (let seq = 1; seq <= 300; seq++) {
      for (const it of generateOrder(seq, orderableItems(base), T0).items) expect(orderableItems(base)).toContain(it.itemId);
      const o = generateOrder(seq, pool, T0);
      for (const it of o.items) {
        const recipe = getRecipe(it.itemId);
        expect(growable.has(it.itemId) || (recipe && recipe.inputs.every((i) => growable.has(i.itemId)))).toBeTruthy();
      }
      expect(o.reward).toBeGreaterThan(0);
      expect(new Set(o.items.map((i) => i.itemId)).size).toBe(o.items.length);
    }
  });

  it('delivers from backpack and barn, pays once, and schedules a replacement', () => {
    let s = refreshOrders(createNewGameState(T0), T0);
    const order = s.orders.active[0]!;
    const half: Record<string, number> = {};
    const rest: Record<string, number> = {};
    for (const it of order.items) {
      half[it.itemId] = Math.ceil(it.quantity / 2);
      rest[it.itemId] = it.quantity - half[it.itemId]! + 1;
    }
    s = { ...s, backpack: bag(half), warehouse: { level: 1, storage: bag(rest, 16) } };
    const delivered = ok(deliverOrder(s, order.id, T0 + 10));
    expect(delivered.coins).toBe(s.coins + order.reward);
    expect(delivered.orders.active.some((o) => o.id === order.id)).toBe(false);
    expect(delivered.orders.refillAt).toEqual([T0 + 10 + ORDERS.refillAfterDeliveryMs]);
    for (const it of order.items) expect(countItem(delivered.backpack, it.itemId) + countItem(delivered.warehouse.storage, it.itemId)).toBe(1);
    expect(deliverOrder(delivered, order.id, T0 + 11).ok).toBe(false);
    const refilled = refreshOrders(delivered, T0 + 10 + ORDERS.refillAfterDeliveryMs);
    expect(refilled.orders.active).toHaveLength(ORDERS.slots);
  });

  it('refuses delivery without every item and changes nothing', () => {
    const s = refreshOrders(createNewGameState(T0), T0);
    const order = s.orders.active[0]!;
    const r = deliverOrder(s, order.id, T0);
    expect(r.ok).toBe(false);
  });

  it('lets the player set an order aside without penalty', () => {
    const s = refreshOrders(createNewGameState(T0), T0);
    const next = ok(discardOrder(s, s.orders.active[1]!.id, T0 + 5));
    expect(next.coins).toBe(s.coins);
    expect(next.orders.active).toHaveLength(ORDERS.slots - 1);
    expect(next.orders.refillAt).toEqual([T0 + 5 + ORDERS.refillAfterDiscardMs]);
  });
});
