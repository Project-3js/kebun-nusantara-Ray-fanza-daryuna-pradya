import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { plotLayout } from '../../src/config/gameConfig';
import { convertLegacyXp, legacyXpForLevel, levelRewardCoins, xpForLevel } from '../../src/config/progression';

function legacyLevel(xp: number): number {
  let l = 1;
  while (l < 20 && xp >= legacyXpForLevel(l + 1)) l++;
  return l;
}
import { WORKER_LEVELS } from '../../src/config/workers';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyEvents } from '../../src/progression/events';
import { addXp, levelForXp } from '../../src/progression/progression';
import { acceptSide, claimMain, refreshDaily } from '../../src/quests/quests';
import { discover } from '../../src/exploration/exploration';
import { unlockRegion } from '../../src/regions/regions';
import { assignWorker, hireWorker, runWorkers } from '../../src/workers/workers';
import { SaveManager } from '../../src/persistence/SaveManager';
import { checksumOf, SCHEMA_VERSION } from '../../src/persistence/schema';
import { countItem } from '../../src/inventory/inventory';

const T0 = new Date(2026, 10, 30, 9, 0, 0).getTime();

function must(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  return r.state;
}

/** A save as Phase 2 (schema v2) wrote it, with some history in the stats. */
function phase2Save(): Record<string, unknown> {
  const v2: Record<string, unknown> = { ...createNewGameState(T0) };
  for (const key of ['xp', 'levelRewardsClaimed', 'regions', 'quests', 'workers', 'exploration']) delete v2[key];
  const plots = (v2.plots as Array<{ id: string; state: unknown }>).slice(0, 12).map((p, i) => (i === 0 ? { id: p.id, state: { kind: 'tilled' } } : p));
  return {
    ...v2,
    plots,
    coins: 333,
    stats: { tilled: 10, planted: 8, watered: 6, fertilized: 1, harvested: 6, sold: 40, ordersDelivered: 2, produced: 3 },
  };
}

describe('Phase 3 persistence (IndexedDB)', () => {
  it('migrates a Phase 2 save: new regions’ plots, retroactive XP, level rewards paid once', async () => {
    const factory = new IDBFactory();
    const m = new SaveManager({ factory, dbName: 'v2' });
    const data = phase2Save();
    await m.writeRecord({ slot: 'main', schemaVersion: 2, appVersion: '0.2.0', savedAt: T0, checksum: checksumOf(data), data });
    const loaded = await m.load();
    m.close();
    if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
    const s = loaded.state;
    expect(s.plots).toHaveLength(plotLayout().length);
    expect(s.plots[0]!.state).toEqual({ kind: 'tilled' });
    expect(s.plots.slice(12).every((p) => p.state.kind === 'wild')).toBe(true);
    // Work done counts as XP on the curve of the time, then moves to today’s curve (v5).
    const retro = 10 + 8 + 6 + 3 * 6 + 10 * 2 + 3 * 3 + Math.floor(40 / 2);
    expect(s.xp).toBe(convertLegacyXp(retro));
    expect(levelForXp(s.xp)).toBe(legacyLevel(retro));
    expect(s.coins).toBe(333);
    expect(s.regions).toEqual(['tropical-lowland']);
    // Pending level rewards are settled exactly once on the first XP change.
    const level = levelForXp(s.xp);
    const settled = addXp(s, 0);
    let expected = 333;
    for (let l = 2; l <= level; l++) expected += levelRewardCoins(l);
    expect(settled.state.coins).toBe(expected);
    expect(addXp(settled.state, 0).state.coins).toBe(expected);
  });

  it('round-trips quests, regions, workers and exploration exactly', async () => {
    const factory = new IDBFactory();
    let s: GameState = { ...createNewGameState(T0), coins: 5000, xp: xpForLevel(6), levelRewardsClaimed: 6 };
    s = refreshDaily(s, T0);
    s = applyEvents(s, [1, 2, 3].map(() => ({ type: 'harvest' as const, cropId: 'corn', quantity: 2 }))).state;
    s = must(claimMain(s, 'main-first-harvest'));
    s = must(acceptSide(s, 'side-ijah-tomato'));
    s = must(discover(s, 'old-shrine'));
    s = must(unlockRegion(s, 'highland-plantation'));
    s = must(hireWorker(s, 'field', T0));
    s = must(assignWorker(s, s.workers.list[0]!.id, 'highland-plantation', T0));
    const m = new SaveManager({ factory, dbName: 'p3' });
    await m.save(s, T0 + 1);
    m.close();
    const again = new SaveManager({ factory, dbName: 'p3' });
    const loaded = await again.load();
    again.close();
    expect(loaded.status === 'ok' && loaded.state).toEqual(s);
    expect((await (async () => {
      const x = new SaveManager({ factory, dbName: 'p3' });
      const r = await x.readRecord('main');
      x.close();
      return r?.schemaVersion;
    })())).toBe(SCHEMA_VERSION);
  });

  it('workers’ offline rounds happen exactly once across saves and reloads', async () => {
    const factory = new IDBFactory();
    const base = createNewGameState(T0);
    let s: GameState = {
      ...base,
      coins: 1000,
      xp: xpForLevel(3),
      levelRewardsClaimed: 3,
      plots: base.plots.map((p, i) => (i < 4 ? { id: p.id, state: { kind: 'planted' as const, cropId: 'tomato', plantedAt: T0, wateredAt: null, fertilized: false } } : p)),
    };
    s = must(hireWorker(s, 'field', T0));
    s = must(assignWorker(s, s.workers.list[0]!.id, 'tropical-lowland', T0));
    const m = new SaveManager({ factory, dbName: 'offline-workers' });
    await m.save(s, T0);

    // Closed for two hours.
    const later = T0 + 2 * 3600_000;
    const loaded = await m.load();
    if (loaded.status !== 'ok') throw new Error('load failed');
    const first = runWorkers(loaded.state, later);
    // Each harvest returns a seed to the barn, which the worker replants: many cycles in two hours.
    expect(first.report.harvested).toBeGreaterThan(20);
    expect(first.report.planted).toBe(first.report.harvested);
    const expectedRounds = Math.floor((later - T0) / WORKER_LEVELS[0]!.intervalMs);
    expect(first.report.rounds).toBe(expectedRounds);
    await m.save(first.state, later);

    // Reload and run again at the same moment: nothing more happens.
    const reloaded = await m.load();
    m.close();
    if (reloaded.status !== 'ok') throw new Error('reload failed');
    const second = runWorkers(reloaded.state, later);
    expect(second.report.rounds).toBe(0);
    expect(countItem(second.state.warehouse.storage, 'tomato')).toBe(countItem(first.state.warehouse.storage, 'tomato'));
    expect(countItem(first.state.warehouse.storage, 'tomato')).toBeGreaterThanOrEqual(first.report.harvested * getCrop('tomato')!.baseYield);
  });
});
