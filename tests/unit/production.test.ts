import { describe, expect, it } from 'vitest';
import { getBuilding, getRecipe } from '../../src/config/production';
import { advanceAll, advanceBuilding, buildFacility, collectProducts, levelOf, productionStatus, queueRecipe, upgradeFacility } from '../../src/economy/production';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer, type Container } from '../../src/inventory/inventory';
import { validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;
const FLOUR_MS = getRecipe('corn-flour')!.durationSec * 1000;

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

const mill = (s: GameState) => s.buildings.find((b) => b.id === 'corn-mill')!;
const farmer = (items: Record<string, number>, over: Partial<GameState> = {}): GameState => ({ ...createNewGameState(T0), backpack: bag(items), ...over });

describe('production queue', () => {
  it('takes ingredients when queued and starts the first job immediately', () => {
    const s = ok(queueRecipe(farmer({ corn: 7 }), 'corn-mill', 'corn-flour', T0));
    expect(countItem(s.backpack, 'corn')).toBe(4);
    expect(mill(s).queue).toEqual([{ id: 'job-1', recipeId: 'corn-flour', startedAt: T0, blockedAt: null, durationMs: FLOUR_MS }]);
  });

  it('takes ingredients from the barn when the backpack runs short', () => {
    const s = ok(queueRecipe(farmer({ corn: 1 }, { warehouse: { level: 1, storage: bag({ corn: 5 }, 16) } }), 'corn-mill', 'corn-flour', T0));
    expect(countItem(s.backpack, 'corn')).toBe(0);
    expect(countItem(s.warehouse.storage, 'corn')).toBe(3);
  });

  it('refuses without ingredients, past the queue limit, in unbuilt buildings, or for the wrong building', () => {
    const base = farmer({ corn: 30, chili: 10, tomato: 10 });
    expect(queueRecipe(farmer({ corn: 2 }), 'corn-mill', 'corn-flour', T0).ok).toBe(false);
    let s = base;
    for (let i = 0; i < levelOf(mill(base)).queueSlots; i++) s = ok(queueRecipe(s, 'corn-mill', 'corn-flour', T0));
    const full = queueRecipe(s, 'corn-mill', 'corn-flour', T0);
    expect(full).toMatchObject({ ok: false, message: 'The queue is full.' });
    expect(queueRecipe(base, 'sambal-kitchen', 'sambal', T0).ok).toBe(false);
    expect(queueRecipe(base, 'corn-mill', 'sambal', T0).ok).toBe(false);
  });

  it('completes jobs in sequence from timestamps, including offline', () => {
    let s = farmer({ corn: 6 });
    s = ok(queueRecipe(s, 'corn-mill', 'corn-flour', T0));
    s = ok(queueRecipe(s, 'corn-mill', 'corn-flour', T0 + 1000));
    expect(mill(s).queue[1]!.startedAt).toBeNull();
    const half = advanceAll(s, T0 + FLOUR_MS);
    expect(half.completed.map((c) => c.jobId)).toEqual(['job-1']);
    expect(mill(half.state).queue[0]!.startedAt).toBe(T0 + FLOUR_MS);
    // Hours later (game closed): everything is done, each job exactly once.
    const later = advanceAll(half.state, T0 + 10 * 60 * 60 * 1000);
    expect(later.completed.map((c) => c.jobId)).toEqual(['job-2']);
    expect(countItem(mill(later.state).storage, 'corn-flour')).toBe(2);
    expect(later.state.stats.produced).toBe(2);
  });

  it('is idempotent: advancing again produces nothing new', () => {
    let s = ok(queueRecipe(farmer({ corn: 3 }), 'corn-mill', 'corn-flour', T0));
    s = advanceAll(s, T0 + FLOUR_MS).state;
    const again = advanceAll(s, T0 + FLOUR_MS * 5);
    expect(again.completed).toEqual([]);
    expect(again.state).toBe(s);
    expect(countItem(mill(s).storage, 'corn-flour')).toBe(1);
  });

  it('pauses when storage is full, loses nothing, and resumes after collecting', () => {
    let s = farmer({ corn: 30 }, { buildings: createNewGameState(T0).buildings.map((b) => (b.id === 'corn-mill' ? { ...b, storage: createContainer(10, [{ itemId: 'corn-flour', quantity: 6 }], 6) } : b)) });
    s = ok(queueRecipe(s, 'corn-mill', 'corn-flour', T0));
    s = ok(queueRecipe(s, 'corn-mill', 'corn-flour', T0));
    const stuck = advanceAll(s, T0 + FLOUR_MS * 10);
    expect(stuck.completed).toEqual([]);
    expect(mill(stuck.state).queue).toHaveLength(2);
    expect(mill(stuck.state).queue[0]!.blockedAt).toBe(T0 + FLOUR_MS * 10);
    expect(productionStatus(mill(stuck.state), T0 + FLOUR_MS * 10).paused).toBe(true);

    const collectAt = T0 + FLOUR_MS * 20;
    const collected = ok(collectProducts(stuck.state, 'corn-mill', 'backpack', collectAt));
    // The paused job lands in storage at collection time; the next job starts then, not earlier.
    expect(countItem(collected.backpack, 'corn-flour')).toBe(6);
    expect(countItem(mill(collected).storage, 'corn-flour')).toBe(1);
    expect(mill(collected).queue[0]!.startedAt).toBe(collectAt);
    const done = advanceAll(collected, collectAt + FLOUR_MS);
    expect(countItem(mill(done.state).storage, 'corn-flour')).toBe(2);
  });

  it('collects only what fits and leaves the rest safely in the building', () => {
    let s = farmer({}, { buildings: createNewGameState(T0).buildings.map((b) => (b.id === 'corn-mill' ? { ...b, storage: createContainer(10, [{ itemId: 'corn-flour', quantity: 4 }], 6) } : b)) });
    s = { ...s, backpack: createContainer(12, Array.from({ length: 12 }, () => ({ itemId: 'corn', quantity: 50 }))) };
    const r = collectProducts(s, 'corn-mill', 'backpack', T0);
    expect(r.ok).toBe(false);
    expect(countItem(mill(s).storage, 'corn-flour')).toBe(4);
    const toBarn = ok(collectProducts(s, 'corn-mill', 'warehouse', T0));
    expect(countItem(toBarn.warehouse.storage, 'corn-flour')).toBe(4);
    expect(mill(toBarn).storage.stacks).toEqual([]);
  });

  it('builds and upgrades facilities with coins, keeping queued jobs and stored goods', () => {
    const cost = getBuilding('sambal-kitchen')!.buildCost;
    expect(buildFacility(farmer({}, { coins: cost - 1 }), 'sambal-kitchen').ok).toBe(false);
    let s = ok(buildFacility(farmer({ chili: 4, tomato: 4 }, { coins: cost + 500 }), 'sambal-kitchen'));
    expect(s.coins).toBe(500);
    expect(buildFacility(s, 'sambal-kitchen').ok).toBe(false);
    s = ok(queueRecipe(s, 'sambal-kitchen', 'sambal', T0));
    s = advanceAll(s, T0 + getRecipe('sambal')!.durationSec * 1000).state;
    s = ok(queueRecipe(s, 'sambal-kitchen', 'sambal', T0 + 200_000));
    const before = s.buildings.find((b) => b.id === 'sambal-kitchen')!;
    const up = ok(upgradeFacility(s, 'sambal-kitchen'));
    const after = up.buildings.find((b) => b.id === 'sambal-kitchen')!;
    expect(after.level).toBe(2);
    expect(after.queue).toEqual(before.queue);
    expect(after.storage.stacks).toEqual(before.storage.stacks);
    expect(after.storage.maxItems).toBe(getBuilding('sambal-kitchen')!.levels[1]!.storageItems);
    expect(up.coins).toBe(500 - getBuilding('sambal-kitchen')!.levels[0]!.upgradeCost!);
  });

  it('does nothing for an empty building', () => {
    const b = mill(createNewGameState(T0));
    expect(advanceBuilding(b, T0 + 1e9).building).toBe(b);
  });
});
