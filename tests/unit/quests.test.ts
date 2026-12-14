import { describe, expect, it } from 'vitest';
import { xpForLevel } from '../../src/config/progression';
import { DAILY_COUNT, DAILY_POOL, MAIN_QUESTS, SIDE_QUESTS } from '../../src/config/quests';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer } from '../../src/inventory/inventory';
import { applyEvents } from '../../src/progression/events';
import { playerLevel } from '../../src/progression/progression';
import { abandonSide, acceptSide, claimDaily, claimMain, claimSide, currentMainQuest, dailyIdsFor, dayKey, mainStatus, refreshDaily, sideQuestsOffered } from '../../src/quests/quests';
import { validateGameState } from '../../src/persistence/schema';
import { getItem } from '../../src/config/items';
import { RECIPES } from '../../src/config/production';
import { getRegion } from '../../src/config/regions';
import { CROPS, getCrop } from '../../src/config/crops';

const T0 = new Date(2026, 10, 30, 9, 0, 0).getTime();

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  const v = validateGameState(r.state);
  if (!v.ok) throw new Error(v.errors.join('; '));
  return r.state;
}

function withItems(s: GameState, items: Record<string, number>): GameState {
  const r = applyDeltas(createContainer(12), Object.entries(items).map(([itemId, delta]) => ({ itemId, delta })));
  if (!r.ok) throw new Error(r.error);
  return { ...s, backpack: r.container };
}

describe('main quests', () => {
  it('progress from events, and pay exactly once', () => {
    let s = createNewGameState(T0);
    expect(currentMainQuest(s)?.id).toBe('main-first-harvest');
    s = applyEvents(s, [1, 2, 3].map(() => ({ type: 'harvest' as const, cropId: 'corn', quantity: 2 }))).state;
    expect(mainStatus(s)).toMatchObject({ current: 3, target: 3, done: true });
    const coins = s.coins;
    const claimed = ok(claimMain(s, 'main-first-harvest'));
    expect(claimed.coins).toBe(coins + MAIN_QUESTS[0]!.reward.coins);
    expect(currentMainQuest(claimed)?.id).toBe('main-market-day');
    expect(claimed.quests.mainProgress).toBe(0);
    // Claiming the same quest again is refused and changes nothing.
    expect(claimMain(claimed, 'main-first-harvest').ok).toBe(false);
    expect(claimMain(s, 'main-market-day').ok).toBe(false);
  });

  it('refuses to pay before the objective is met', () => {
    expect(claimMain(createNewGameState(T0), 'main-first-harvest').ok).toBe(false);
  });

  it('only counts the right crop when a quest names one', () => {
    const s = { ...createNewGameState(T0), quests: { ...createNewGameState(T0).quests, mainIndex: MAIN_QUESTS.findIndex((q) => q.id === 'main-pineapple') } };
    const after = applyEvents(s, [{ type: 'harvest', cropId: 'corn', quantity: 2 }, { type: 'harvest', cropId: 'pineapple', quantity: 2 }]).state;
    expect(after.quests.mainProgress).toBe(1);
  });

  it('reads state objectives (level, building, region) from the game', () => {
    const base = createNewGameState(T0);
    const atLevel = { ...base, quests: { ...base.quests, mainIndex: MAIN_QUESTS.findIndex((q) => q.id === 'main-level-3') } };
    expect(mainStatus(atLevel)?.done).toBe(false);
    expect(mainStatus({ ...atLevel, xp: xpForLevel(3) })?.done).toBe(true);
    const region = { ...base, quests: { ...base.quests, mainIndex: MAIN_QUESTS.findIndex((q) => q.id === 'main-highland') } };
    expect(mainStatus({ ...region, regions: ['tropical-lowland', 'highland-plantation'] })?.done).toBe(true);
  });

  it('can always be finished: every quest needs only things unlocked by earlier steps', () => {
    // Walk the chain tracking the level the player must have reached.
    let level = 1;
    const regions = new Set<string>(['tropical-lowland']);
    for (const q of MAIN_QUESTS) {
      const o = q.objective;
      if (o.kind === 'reach-level') level = Math.max(level, o.level);
      if (o.kind === 'unlock-region') {
        level = Math.max(level, getRegion(o.regionId)!.unlock.level);
        regions.add(o.regionId);
      }
      if (o.kind === 'harvest' && o.cropId) {
        const crop = getCrop(o.cropId)!;
        expect(crop.regions.some((r) => regions.has(r)), q.id).toBe(true);
        level = Math.max(level, crop.unlockLevel);
      }
      if (o.kind === 'collect' && o.itemId) {
        const recipe = RECIPES.find((r) => r.output.itemId === o.itemId)!;
        for (const i of recipe.inputs) {
          const c = CROPS.find((x) => x.id === i.itemId)!;
          expect(c.regions.some((r) => regions.has(r)), q.id).toBe(true);
        }
      }
      if (q.reward.items) for (const it of q.reward.items) expect(getItem(it.itemId), q.id).toBeDefined();
    }
  });

  it('pays item rewards to the barn when the backpack is full, or refuses with nothing changed', () => {
    const base = createNewGameState(T0);
    const s: GameState = { ...base, xp: xpForLevel(3), levelRewardsClaimed: 3, quests: { ...base.quests, mainIndex: MAIN_QUESTS.findIndex((q) => q.id === 'main-level-3') } };
    const full = { ...s, backpack: createContainer(12, Array.from({ length: 12 }, () => ({ itemId: 'corn', quantity: 50 }))) };
    const toBarn = ok(claimMain(full, 'main-level-3'));
    expect(countItem(toBarn.warehouse.storage, 'seed-pineapple')).toBe(3);
    const barnFull = { ...full, warehouse: { level: 1, storage: createContainer(16, Array.from({ length: 16 }, () => ({ itemId: 'chili', quantity: 50 }))) } };
    const refused = claimMain(barnFull, 'main-level-3');
    expect(refused.ok).toBe(false);
  });
});

describe('side quests', () => {
  it('are offered by their villager when requirements are met', () => {
    const s = createNewGameState(T0);
    expect(sideQuestsOffered(s, 'mbok-ijah').map((q) => q.id)).toEqual(['side-ijah-tomato', 'side-ijah-lele']);
    expect(sideQuestsOffered(s, 'pak-made')).toEqual([]);
  });

  it('can be accepted, dropped without penalty, and claimed once by handing over items', () => {
    let s = withItems(createNewGameState(T0), { tomato: 8 });
    s = ok(acceptSide(s, 'side-ijah-tomato'));
    expect(acceptSide(s, 'side-ijah-tomato').ok).toBe(false);
    const dropped = ok(abandonSide(s, 'side-ijah-tomato'));
    expect(dropped.coins).toBe(s.coins);
    expect(sideQuestsOffered(dropped, 'mbok-ijah').map((q) => q.id)).toContain('side-ijah-tomato');
    const coins = s.coins;
    const done = ok(claimSide(s, 'side-ijah-tomato'));
    expect(countItem(done.backpack, 'tomato')).toBe(2);
    expect(done.coins).toBe(coins + SIDE_QUESTS.find((q) => q.id === 'side-ijah-tomato')!.reward.coins);
    expect(done.quests.sideDone).toEqual(['side-ijah-tomato']);
    expect(claimSide(done, 'side-ijah-tomato').ok).toBe(false);
    expect(sideQuestsOffered(done, 'mbok-ijah').map((q) => q.id)).not.toContain('side-ijah-tomato');
  });

  it('refuses to claim without the items, changing nothing', () => {
    const s = ok(acceptSide(withItems(createNewGameState(T0), { tomato: 2 }), 'side-ijah-tomato'));
    expect(claimSide(s, 'side-ijah-tomato').ok).toBe(false);
  });

  it('limits active side quests', () => {
    let s = { ...createNewGameState(T0), xp: xpForLevel(3), levelRewardsClaimed: 3 };
    s = { ...s, buildings: s.buildings.map((b) => ({ ...b, owned: true })) };
    s = ok(acceptSide(s, 'side-ijah-tomato'));
    s = ok(acceptSide(s, 'side-asep-corn'));
    s = ok(acceptSide(s, 'side-asep-forage'));
    expect(acceptSide(s, 'side-ijah-sambal').ok).toBe(false);
    expect(playerLevel(s)).toBe(3);
  });

  it('every side quest names a real villager and real items', () => {
    for (const q of SIDE_QUESTS) {
      if (q.objective.kind === 'bring') expect(getItem(q.objective.itemId), q.id).toBeDefined();
      expect(['mbok-ijah', 'kang-asep', 'pak-made', 'pak-wayan', 'ci-mei']).toContain(q.giver);
    }
  });
});

describe('daily quests', () => {
  it('picks the same tasks for the same day, and different days can differ', () => {
    expect(dailyIdsFor('2026-11-30')).toEqual(dailyIdsFor('2026-11-30'));
    expect(dailyIdsFor('2026-11-30')).toHaveLength(DAILY_COUNT);
    expect(new Set(dailyIdsFor('2026-11-30')).size).toBe(DAILY_COUNT);
    const many = new Set(Array.from({ length: 20 }, (_, i) => dailyIdsFor(`2026-12-${String(i + 1).padStart(2, '0')}`).join()));
    expect(many.size).toBeGreaterThan(1);
  });

  it('resets on a new day without penalty and pays each task once per day', () => {
    let s = refreshDaily(createNewGameState(T0), T0);
    expect(s.quests.daily.day).toBe(dayKey(T0));
    const task = s.quests.daily.items[0]!;
    const def = DAILY_POOL.find((d) => d.id === task.id)!;
    s = { ...s, quests: { ...s.quests, daily: { ...s.quests.daily, items: s.quests.daily.items.map((q) => (q.id === task.id ? { ...q, progress: 999 } : q)) } } };
    const claimed = ok(claimDaily(s, task.id));
    expect(claimed.coins).toBe(s.coins + def.reward.coins);
    expect(claimDaily(claimed, task.id).ok).toBe(false);
    // Same day again: nothing changes.
    expect(refreshDaily(claimed, T0 + 60_000)).toBe(claimed);
    // Next day: fresh tasks, nothing lost or charged.
    const tomorrow = refreshDaily(claimed, T0 + 24 * 3600_000);
    expect(tomorrow.quests.daily.day).not.toBe(claimed.quests.daily.day);
    expect(tomorrow.quests.daily.items.every((q) => !q.claimed && q.progress === 0)).toBe(true);
    expect(tomorrow.coins).toBe(claimed.coins);
  });

  it('can’t be reset by setting the date back', () => {
    const today = refreshDaily(createNewGameState(T0), T0);
    expect(refreshDaily(today, T0 - 3 * 24 * 3600_000)).toBe(today);
  });

  it('only uses objectives that are possible in the starting farm', () => {
    // v1.10: fishing too (the embung and its spot are there from the start).
    for (const d of DAILY_POOL) expect(['harvest', 'water', 'plant', 'earn', 'deliver', 'collect', 'forage', 'fish']).toContain(d.objective.kind);
  });
});
