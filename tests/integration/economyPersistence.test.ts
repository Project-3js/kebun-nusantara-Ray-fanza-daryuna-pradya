import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { ORDERS, STARTING_COINS } from '../../src/config/economy';
import { getRecipe } from '../../src/config/production';
import { refreshOrders } from '../../src/economy/orders';
import { advanceAll, buildFacility, queueRecipe } from '../../src/economy/production';
import { sellItem } from '../../src/economy/market';
import { moveItems } from '../../src/economy/warehouse';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer } from '../../src/inventory/inventory';
import { SaveManager } from '../../src/persistence/SaveManager';
import { SCHEMA_VERSION, checksumOf } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;

function must(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  return r.state;
}

/** A save exactly as Phase 1 (schema v1) wrote it. */
function phase1Save(): Record<string, unknown> {
  const plots = createNewGameState(T0).plots.map((p, i) =>
    i === 0 ? { id: p.id, state: { kind: 'planted', cropId: 'corn', plantedAt: T0, wateredAt: T0 + 1, fertilized: false } } : i === 1 ? { id: p.id, state: { kind: 'tilled' } } : p,
  );
  return {
    createdAt: T0,
    lastSeenAt: T0 + 5000,
    playTimeSec: 321,
    player: { x: 1, z: 2, facing: 0.5 },
    backpack: { capacity: 12, stacks: [{ itemId: 'corn', quantity: 7 }, { itemId: 'seed-corn', quantity: 4 }, { itemId: 'fertilizer', quantity: 2 }] },
    plots,
    selectedTool: 'can',
    selectedSeedCropId: 'chili',
    tutorial: { status: 'completed', stepIndex: 7, seen: ['moved', 'camera', 'tilled', 'planted', 'watered', 'harvested', 'backpack'] },
    stats: { tilled: 5, planted: 4, watered: 3, fertilized: 1, harvested: 2 },
  };
}

describe('economy persistence (IndexedDB)', () => {
  it('upgrades a Phase 1 save to the Phase 2 schema without losing anything', async () => {
    const factory = new IDBFactory();
    const m = new SaveManager({ factory, dbName: 'migrate' });
    const data = phase1Save();
    await m.writeRecord({ slot: 'main', schemaVersion: 1, appVersion: '0.1.0', savedAt: T0 + 5000, checksum: checksumOf(data), data });
    const loaded = await m.load();
    if (loaded.status !== 'ok') throw new Error(`load failed: ${JSON.stringify(loaded)}`);
    const s = loaded.state;
    expect(s.coins).toBe(STARTING_COINS);
    // v1.4 adds four rice seedlings for the new paddies.
    expect(s.backpack.stacks).toEqual([{ itemId: 'corn', quantity: 7 }, { itemId: 'seed-corn', quantity: 4 }, { itemId: 'fertilizer', quantity: 2 }, { itemId: 'seed-rice', quantity: 4 }]);
    expect(s.plots[0]!.state).toEqual({ kind: 'planted', cropId: 'corn', plantedAt: T0, wateredAt: T0 + 1, fertilized: false });
    expect(s.plots[1]!.state).toEqual({ kind: 'tilled' });
    expect(s.player).toEqual({ x: 1, z: 2, facing: 0.5 });
    expect(s.tutorial.status).toBe('completed');
    expect(s.stats).toMatchObject({ tilled: 5, harvested: 2, sold: 0, ordersDelivered: 0, produced: 0 });
    expect(s.warehouse.level).toBe(1);
    expect(s.buildings.find((b) => b.id === 'corn-mill')?.owned).toBe(true);
    expect(s.buildings.find((b) => b.id === 'sambal-kitchen')?.owned).toBe(false);
    // The order board fills as soon as the migrated game runs.
    expect(refreshOrders(s, s.lastSeenAt).orders.active).toHaveLength(ORDERS.slots);
    // Saving again writes the current schema version.
    await m.save(s, T0 + 6000);
    expect((await m.readRecord('main'))?.schemaVersion).toBe(SCHEMA_VERSION);
    m.close();
  });

  it('round-trips coins, barn, buildings, queues and orders exactly', async () => {
    const factory = new IDBFactory();
    let s = refreshOrders(createNewGameState(T0), T0);
    const r = applyDeltas(createContainer(12), [{ itemId: 'corn', delta: 30 }, { itemId: 'chili', delta: 10 }, { itemId: 'tomato', delta: 10 }]);
    if (!r.ok) throw new Error(r.error);
    s = { ...s, backpack: r.container, coins: 400 };
    s = must(sellItem(s, 'corn', 6, T0));
    s = must(moveItems(s, 'corn', 9, 'backpack', 'warehouse'));
    s = must(buildFacility(s, 'sambal-kitchen'));
    s = must(queueRecipe(s, 'corn-mill', 'corn-flour', T0));
    s = must(queueRecipe(s, 'corn-mill', 'corn-flour', T0));
    s = must(queueRecipe(s, 'sambal-kitchen', 'sambal', T0));
    const m = new SaveManager({ factory, dbName: 'roundtrip' });
    await m.save(s, T0 + 10);
    m.close();
    const reopened = new SaveManager({ factory, dbName: 'roundtrip' });
    const loaded = await reopened.load();
    reopened.close();
    expect(loaded.status === 'ok' && loaded.state).toEqual(s);
  });

  it('production keeps running while the game is closed and completes each job once', async () => {
    const factory = new IDBFactory();
    const r = applyDeltas(createContainer(12), [{ itemId: 'corn', delta: 9 }]);
    if (!r.ok) throw new Error(r.error);
    let s: GameState = { ...createNewGameState(T0), backpack: r.container };
    s = must(queueRecipe(s, 'corn-mill', 'corn-flour', T0));
    s = must(queueRecipe(s, 'corn-mill', 'corn-flour', T0));
    const saver = new SaveManager({ factory, dbName: 'offline-production' });
    await saver.save(s, T0 + 1000);
    saver.close();

    // Closed for one hour, then reopened.
    const later = T0 + 60 * 60 * 1000;
    const loader = new SaveManager({ factory, dbName: 'offline-production' });
    const loaded = await loader.load();
    if (loaded.status !== 'ok') throw new Error('load failed');
    const first = advanceAll(loaded.state, later);
    expect(first.completed).toHaveLength(2);
    const mill = first.state.buildings.find((b) => b.id === 'corn-mill')!;
    expect(countItem(mill.storage, 'corn-flour')).toBe(2);
    expect(mill.queue).toEqual([]);

    // Saving and reloading again must not produce the same jobs a second time.
    await loader.save(first.state, later);
    const again = await loader.load();
    loader.close();
    if (again.status !== 'ok') throw new Error('reload failed');
    const second = advanceAll(again.state, later + 60 * 60 * 1000);
    expect(second.completed).toEqual([]);
    expect(countItem(second.state.buildings.find((b) => b.id === 'corn-mill')!.storage, 'corn-flour')).toBe(2);
    expect(getRecipe('corn-flour')).toBeDefined();
  });
});
