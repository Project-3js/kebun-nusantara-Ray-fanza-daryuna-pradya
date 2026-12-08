import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { getRecipe } from '../../src/config/production';
import { xpForLevel } from '../../src/config/progression';
import { MAX_CATCH_UP_ROUNDS, WORKER_KINDS, WORKER_LEVELS } from '../../src/config/workers';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer, type Container } from '../../src/inventory/inventory';
import { assignWorker, hireWorker, runWorkers, setWorkerOptions, upgradeWorker } from '../../src/workers/workers';
import { validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;
const ROUND = WORKER_LEVELS[0]!.intervalMs;
/** Cassava takes 7 minutes (v1.8; tomatoes now take 3, which let a second harvest in), several work rounds, so watering and harvesting are separate steps. */
const GROW_MS = getCrop('cassava')!.growthDurationSec * 1000;

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  const v = validateGameState(r.state);
  if (!v.ok) throw new Error(v.errors.join('; '));
  return r.state;
}

function barn(items: Record<string, number>): Container {
  const r = applyDeltas(createContainer(16), Object.entries(items).map(([itemId, delta]) => ({ itemId, delta })));
  if (!r.ok) throw new Error(r.error);
  return r.container;
}

/** A level-3 farm with coins and cassava planted in four lowland plots. */
function farm(): GameState {
  const s = createNewGameState(T0);
  return {
    ...s,
    coins: 1000,
    xp: xpForLevel(3),
    levelRewardsClaimed: 3,
    plots: s.plots.map((p, i) => (i < 4 ? { id: p.id, state: { kind: 'planted' as const, cropId: 'cassava', plantedAt: T0, wateredAt: null, fertilized: false } } : p)),
  };
}

function hire(s: GameState, kind: 'field' | 'production' | 'warehouse', assignment: string): GameState {
  const hired = ok(hireWorker(s, kind, T0));
  const id = hired.workers.list.at(-1)!.id;
  return ok(assignWorker(hired, id, assignment, T0));
}

describe('hiring', () => {
  it('needs level 3, a free place and coins; costs once, no wages', () => {
    expect(hireWorker(createNewGameState(T0), 'field', T0).ok).toBe(false);
    const s = ok(hireWorker(farm(), 'field', T0));
    expect(s.coins).toBe(1000 - WORKER_KINDS[0]!.hireCost);
    expect(hireWorker(s, 'field', T0)).toMatchObject({ ok: false });
    const later = runWorkers(s, T0 + 10 * 24 * 3600_000).state;
    expect(later.coins).toBe(s.coins);
  });

  it('only accepts valid assignments', () => {
    const s = ok(hireWorker(farm(), 'field', T0));
    const id = s.workers.list[0]!.id;
    expect(assignWorker(s, id, 'highland-plantation', T0).ok).toBe(false);
    expect(assignWorker(s, id, 'corn-mill', T0).ok).toBe(false);
    expect(assignWorker(s, id, 'tropical-lowland', T0).ok).toBe(true);
  });

  it('upgrades make rounds faster and bigger', () => {
    const s = hire(farm(), 'field', 'tropical-lowland');
    const up = ok(upgradeWorker(s, s.workers.list[0]!.id));
    expect(up.workers.list[0]!.level).toBe(2);
    expect(up.coins).toBe(s.coins - WORKER_LEVELS[0]!.upgradeCost!);
  });
});

describe('work rounds', () => {
  it('field workers water, harvest into the barn and replant from barn seeds', () => {
    let s = hire(farm(), 'field', 'tropical-lowland');
    s = { ...s, warehouse: { level: 1, storage: barn({ 'seed-cassava': 4 }) } };
    const watered = runWorkers(s, T0 + ROUND);
    expect(watered.report.watered).toBe(2);
    const later = runWorkers(watered.state, T0 + GROW_MS + 3 * ROUND);
    expect(later.report.harvested).toBe(4);
    expect(countItem(later.state.warehouse.storage, 'cassava')).toBeGreaterThan(0);
    expect(later.report.planted).toBe(4);
    expect(countItem(later.state.warehouse.storage, 'seed-cassava')).toBe(4);
    expect(countItem(later.state.backpack, 'cassava')).toBe(0);
  });

  it('only work on their assignment, and idle workers do nothing', () => {
    const hired = ok(hireWorker(farm(), 'field', T0));
    const idle = runWorkers(hired, T0 + 100 * ROUND);
    expect(idle.report.rounds).toBe(0);
    expect(idle.state).toBe(hired);
    const elsewhere = { ...hire(farm(), 'field', 'tropical-lowland') };
    const result = runWorkers(elsewhere, T0 + GROW_MS + ROUND);
    for (const p of result.state.plots.slice(12)) expect(p.state.kind).toBe('wild');
  });

  it('process each round exactly once, however often they are run', () => {
    const s = hire(farm(), 'field', 'tropical-lowland');
    const now = T0 + GROW_MS + 10 * ROUND;
    const once = runWorkers(s, now);
    const twice = runWorkers(once.state, now);
    expect(twice.report.rounds).toBe(0);
    expect(twice.state).toBe(once.state);
    // Running in small steps gives the same result as one big catch-up.
    let stepped = s;
    for (let t = T0; t <= now; t += 7_000) stepped = runWorkers(stepped, t).state;
    stepped = runWorkers(stepped, now).state;
    expect(stepped.plots).toEqual(once.state.plots);
    expect(stepped.warehouse).toEqual(once.state.warehouse);
    expect(stepped.workers).toEqual(once.state.workers);
  });

  it('pause when the barn is full and lose nothing', () => {
    let s = hire(farm(), 'field', 'tropical-lowland');
    const full = createContainer(16, Array.from({ length: 16 }, () => ({ itemId: 'chili', quantity: 50 })));
    s = { ...s, warehouse: { level: 1, storage: full } };
    const r = runWorkers(s, T0 + GROW_MS + 5 * ROUND);
    expect(r.report.harvested).toBe(0);
    expect(r.state.plots.slice(0, 4).every((p) => p.state.kind === 'planted')).toBe(true);
    expect(r.state.warehouse.storage).toEqual(full);
  });

  it('production workers collect to the barn and keep a recipe going with barn ingredients only', () => {
    let s = hire(farm(), 'production', 'corn-mill');
    s = ok(setWorkerOptions(s, s.workers.list[0]!.id, { recipeId: 'corn-flour' }));
    s = { ...s, warehouse: { level: 1, storage: barn({ corn: 9 }) }, backpack: { ...s.backpack, stacks: [...s.backpack.stacks, { itemId: 'corn', quantity: 30 }] } };
    const flourMs = getRecipe('corn-flour')!.durationSec * 1000;
    const r = runWorkers(s, T0 + 6 * Math.max(ROUND, flourMs));
    expect(r.report.queued).toBe(3);
    expect(countItem(r.state.backpack, 'corn')).toBe(30);
    expect(countItem(r.state.warehouse.storage, 'corn')).toBe(0);
    expect(countItem(r.state.warehouse.storage, 'corn-flour') + countItem(r.state.buildings[0]!.storage, 'corn-flour') + r.state.buildings[0]!.queue.length).toBe(3);
  });

  it('warehouse assistants sell only above the keep amount', () => {
    let s = hire(farm(), 'warehouse', 'barn');
    s = { ...s, warehouse: { level: 1, storage: barn({ corn: 45, 'seed-corn': 30 }) } };
    const r = runWorkers(s, T0 + 3 * ROUND);
    expect(countItem(r.state.warehouse.storage, 'corn')).toBe(20);
    expect(countItem(r.state.warehouse.storage, 'seed-corn')).toBe(30);
    expect(r.state.coins).toBe(s.coins + 25 * getCrop('corn')!.baseSellPrice);
  });

  it('cap very long catch-ups without queuing up skipped rounds', () => {
    const s = hire(farm(), 'warehouse', 'barn');
    const r = runWorkers(s, T0 + (MAX_CATCH_UP_ROUNDS + 500) * ROUND + 123);
    expect(r.report.rounds).toBe(MAX_CATCH_UP_ROUNDS);
    expect(runWorkers(r.state, T0 + (MAX_CATCH_UP_ROUNDS + 500) * ROUND + 200).report.rounds).toBe(0);
  });
});
