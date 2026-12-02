import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { FERTILIZER_ITEM_ID } from '../../src/config/items';
import { GameClock } from '../../src/core/clock';
import { claimSeedCrate, makeCompost } from '../../src/farming/farmProps';
import { isReady, performAction, recommendAction, type FarmAction } from '../../src/farming/farming';
import { cropStage } from '../../src/farming/growth';
import { createNewGameState, type GameState } from '../../src/game/state';
import { countItem, validateContainer } from '../../src/inventory/inventory';
import { SaveManager } from '../../src/persistence/SaveManager';
import { rainedOn } from '../../src/environment/environment';

const T0 = 1_700_000_000_000;
const corn = getCrop('corn')!;

/** Applies the recommended action to plot 0, the way the Auto tool does in-game. */
function act(state: GameState, now: number, expected: FarmAction): GameState {
  const plot = state.plots[0]!;
  const ctx = { now, backpack: state.backpack, selectedSeedCropId: state.selectedSeedCropId, canWater: state.wateringCan.water };
  const plan = recommendAction(plot, ctx);
  expect(plan.action).toBe(expected);
  const r = performAction(expected, plot, ctx);
  if (!r.ok) throw new Error(r.error);
  return { ...state, backpack: r.backpack, plots: state.plots.map((p, i) => (i === 0 ? r.plot : p)) };
}

describe('farming loop (integration)', () => {
  it('tills, plants, waters, composts and harvests with correct inventory changes', () => {
    let s = createNewGameState(T0);
    s = act(s, T0, 'till');
    s = act(s, T0, 'plant');
    s = act(s, T0 + 1000, 'water');
    s = act(s, T0 + 2000, 'fertilize');
    expect(countItem(s.backpack, 'seed-corn')).toBe(5);
    expect(countItem(s.backpack, FERTILIZER_ITEM_ID)).toBe(3);
    expect(recommendAction(s.plots[0]!, { now: T0 + 3000, backpack: s.backpack, selectedSeedCropId: 'corn', canWater: s.wateringCan.water }).label).toBe('Growing');
    const ready = T0 + corn.growthDurationSec * 1000;
    s = act(s, ready, 'harvest');
    expect(countItem(s.backpack, 'corn')).toBe(corn.baseYield + 2);
    expect(countItem(s.backpack, 'seed-corn')).toBe(6);
    expect(validateContainer(s.backpack)).toEqual([]);
  });

  it('keeps the farm playable forever: seeds come back and the crate refills', () => {
    let s = createNewGameState(T0);
    s = { ...s, backpack: { ...s.backpack, stacks: s.backpack.stacks.filter((x) => x.itemId === FERTILIZER_ITEM_ID) } };
    const crate = claimSeedCrate(s.backpack);
    expect(crate.ok).toBe(true);
    if (crate.ok) s = { ...s, backpack: crate.backpack };
    let now = T0;
    let expectedCorn = 0;
    for (let cycle = 0; cycle < 10; cycle++) {
      if (s.plots[0]!.state.kind === 'wild') s = act(s, now, 'till');
      s = act(s, now, 'plant');
      // Rain during growth waters the crop, which adds the watering bonus.
      const rain = rainedOn('tropical-lowland', now, now + corn.growthDurationSec * 1000);
      expectedCorn += corn.baseYield + (rain ? corn.care.wateredYieldBonus : 0);
      now += corn.growthDurationSec * 1000;
      s = act(s, now, 'harvest');
      now += 1000;
    }
    expect(countItem(s.backpack, 'seed-corn')).toBe(3);
    expect(countItem(s.backpack, 'corn')).toBe(expectedCorn);
    const compost = makeCompost(s.backpack);
    expect(compost.ok).toBe(true);
  });
});

describe('offline progression (integration with saves)', () => {
  it('a crop planted before closing the game is ready after enough real time passes', async () => {
    const factory = new IDBFactory();
    let wall = T0;
    const clock = new GameClock(() => wall);
    let s = createNewGameState(clock.now());
    s = act(s, clock.now(), 'till');
    s = act(s, clock.now(), 'plant');
    s = act(s, clock.now(), 'water');
    const saver = new SaveManager({ factory, dbName: 'offline' });
    await saver.save({ ...s, lastSeenAt: clock.lastSeenAt }, clock.now());
    saver.close();

    // The browser is closed for two hours.
    wall = T0 + 2 * 60 * 60 * 1000;
    const loader = new SaveManager({ factory, dbName: 'offline' });
    const loaded = await loader.load();
    loader.close();
    if (loaded.status !== 'ok') throw new Error('load failed');
    const reopened = new GameClock(() => wall);
    reopened.restore(loaded.state.lastSeenAt);
    const plot = loaded.state.plots[0]!;
    expect(isReady(plot, reopened.now())).toBe(true);
    expect(plot.state.kind === 'planted' && cropStage(corn, plot.state.plantedAt, reopened.now())).toBe('ready');
    // The watering bonus survives the reload.
    const harvested = act(loaded.state, reopened.now(), 'harvest');
    expect(countItem(harvested.backpack, 'corn')).toBe(corn.baseYield + 1);
  });

  it('a device clock set back after saving never reverses growth', async () => {
    const factory = new IDBFactory();
    const plantedAt = T0;
    let s = createNewGameState(T0);
    s = act(s, T0, 'till');
    s = act(s, plantedAt, 'plant');
    const savedAt = T0 + 60_000;
    const m = new SaveManager({ factory, dbName: 'rollback' });
    await m.save({ ...s, lastSeenAt: savedAt }, savedAt);
    const loaded = await m.load();
    m.close();
    if (loaded.status !== 'ok') throw new Error('load failed');
    const clock = new GameClock(() => T0 - 24 * 60 * 60 * 1000);
    clock.restore(loaded.state.lastSeenAt);
    const plot = loaded.state.plots[0]!;
    expect(plot.state.kind === 'planted' && cropStage(corn, plot.state.plantedAt, clock.now())).toBe(plot.state.kind === 'planted' && cropStage(corn, plantedAt, savedAt));
    expect(clock.now()).toBe(savedAt);
  });
});
