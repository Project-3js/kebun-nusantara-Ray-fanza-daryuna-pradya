import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { DAY_MS, WEATHER_SLOT_MS } from '../../src/config/environment';
import { getAnimal } from '../../src/config/livestock';
import { xpForLevel } from '../../src/config/progression';
import { dayPhase, rainedOn, timeOfDay, weatherAt } from '../../src/environment/environment';
import { harvestPlot, isReady, isWatered } from '../../src/farming/farming';
import { advanceSimulation } from '../../src/game/simulation';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer } from '../../src/inventory/inventory';
import { buyAnimal, feedAnimals } from '../../src/livestock/animals';
import { queueRecipe } from '../../src/economy/production';
import { claimDaily, dayKey, refreshDaily } from '../../src/quests/quests';
import { canSleep, msUntilWake, sleepPlan } from '../../src/sleep/sleep';
import { placeStructure } from '../../src/structures/placement';
import { assignWorker, hireWorker } from '../../src/workers/workers';
import { validateGameState } from '../../src/persistence/schema';

const HOUR = DAY_MS / 24;
/**
 * A game-day boundary at real midday on a fixed date, so a night of game time never crosses
 * a real calendar day (daily tasks follow the calendar) and tests don’t depend on today.
 */
const NOON = new Date(2027, 0, 15, 12, 0, 0).getTime();
const DAY0 = NOON - (NOON % DAY_MS);
const at = (hours: number): number => DAY0 + Math.round(hours * HOUR);

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  return r.state;
}

describe('wake time', () => {
  it('wakes exactly at 06:00 from any time, moving forward by less than a day', () => {
    expect(msUntilWake(at(22))).toBe(8 * HOUR);
    expect(msUntilWake(at(7))).toBe(23 * HOUR);
    expect(msUntilWake(at(3.5))).toBe(2.5 * HOUR);
    for (let i = 0; i < 500; i++) {
      const now = DAY0 + Math.floor(i * 7919.37);
      const ms = msUntilWake(now);
      expect(ms).toBeGreaterThan(0);
      expect(ms).toBeLessThanOrEqual(DAY_MS + DAY_MS / 1440);
      expect((now + ms) % DAY_MS).toBe(6 * HOUR);
      expect(dayPhase(now + ms)).toBe(0.25);
    }
  });

  it('at (or just before) 06:00 it means the next morning, never zero', () => {
    expect(msUntilWake(at(6))).toBe(DAY_MS);
    expect(msUntilWake(at(6) - 200)).toBe(DAY_MS + 200);
  });

  it('the wake hour is configurable, and bad input never gives negative time', () => {
    expect((at(22) + msUntilWake(at(22), 7)) % DAY_MS).toBe(7 * HOUR);
    expect(msUntilWake(Number.NaN)).toBe(DAY_MS);
    expect(msUntilWake(at(22), Number.NaN)).toBe(8 * HOUR);
    expect(msUntilWake(-12345)).toBeGreaterThan(0);
  });

  it('describes the sleep for the confirmation panel', () => {
    expect(sleepPlan(at(22.25))).toMatchObject({ nowLabel: '22:15', wakeLabel: '06:00', gameHours: 7, gameMinutes: 45 });
  });
});

/** A level-6 farm at 22:00 with corn planted, the mill working, fed hens and a field worker. */
function busyFarm(now: number): GameState {
  let s: GameState = { ...createNewGameState(now), coins: 5000, xp: xpForLevel(6), levelRewardsClaimed: 6 };
  const bag = applyDeltas(createContainer(12), [{ itemId: 'corn', delta: 30 }, { itemId: 'seed-tomato', delta: 4 }]);
  if (!bag.ok) throw new Error(bag.error);
  s = { ...s, backpack: bag.container };
  s = { ...s, plots: s.plots.map((p, i) => (i < 2 ? { id: p.id, state: { kind: 'planted' as const, cropId: 'corn', plantedAt: now, wateredAt: null, fertilized: false } } : i < 4 ? { id: p.id, state: { kind: 'planted' as const, cropId: 'tomato', plantedAt: now, wateredAt: now, fertilized: false } } : p)) };
  s = ok(queueRecipe(s, 'corn-mill', 'corn-flour', now));
  s = ok(queueRecipe(s, 'corn-mill', 'corn-flour', now));
  s = ok(placeStructure(s, 'chicken-coop', 24, -10, 0));
  const coop = s.structures[0]!.id;
  s = ok(buyAnimal(s, coop));
  s = ok(buyAnimal(s, coop));
  s = ok(feedAnimals(s, coop, now));
  s = ok(hireWorker(s, 'field', now));
  s = ok(assignWorker(s, s.workers.list[0]!.id, 'tropical-lowland', now));
  return s;
}

describe('sleeping advances every system through the shared simulation step', () => {
  const now = at(22);
  const wakeAt = now + msUntilWake(now);
  const before = busyFarm(now);
  const after = advanceSimulation(before, wakeAt).state;

  it('crops grow and are ready on waking', () => {
    // A farm without workers, so nothing but time touches the plots. A night (22:00 to
    // 06:00) is 8 game hours, which is 8 real minutes: corn (1 min) is ready on waking,
    // pineapple (10 min since v1.8) is not yet.
    const plant = (cropId: string) => ({ ...createNewGameState(now), plots: createNewGameState(now).plots.map((p, i) => (i < 2 ? { id: p.id, state: { kind: 'planted' as const, cropId, plantedAt: now, wateredAt: null, fertilized: false } } : p)) });
    const corn = plant('corn');
    expect(corn.plots.slice(0, 2).every((p) => !isReady(p, now))).toBe(true);
    const slept = advanceSimulation(corn, wakeAt).state;
    expect(slept.plots.slice(0, 2).every((p) => isReady(p, wakeAt))).toBe(true);
    const pineapple = advanceSimulation(plant('pineapple'), wakeAt).state;
    expect(pineapple.plots[0]!.state.kind === 'planted' && !isReady(pineapple.plots[0]!, wakeAt)).toBe(true);
    expect(isReady(pineapple.plots[0]!, now + getCrop('pineapple')!.growthDurationSec * 1000)).toBe(true);
  });

  it('production queues finish', () => {
    expect(after.buildings[0]!.queue).toHaveLength(0);
    expect(countItem(after.buildings[0]!.storage, 'corn-flour')).toBe(2);
  });

  it('fed animals produce once', () => {
    expect(countItem(after.structures[0]!.house!.storage, 'egg')).toBe(2);
    expect(after.structures[0]!.house!.animals.every((a) => a.fedAt === null)).toBe(true);
    expect(getAnimal('chicken')!.durationSec * 1000).toBeLessThan(wakeAt - now);
  });

  it('workers do their rounds while you sleep', () => {
    expect(after.workers.list[0]!.rounds).toBeGreaterThan(0);
    expect(after.workers.list[0]!.lastRoundAt).toBeLessThanOrEqual(wakeAt);
    expect(countItem(after.warehouse.storage, 'corn') + countItem(after.warehouse.storage, 'tomato')).toBeGreaterThan(0);
  });

  it('weather and daylight are those of the morning', () => {
    expect(timeOfDay(dayPhase(wakeAt))).toBe('morning');
    expect(['sunny', 'cloudy', 'rain']).toContain(weatherAt('tropical-lowland', wakeAt));
  });

  it('happens exactly once: a second run changes nothing, and one jump equals living through the night', () => {
    expect(advanceSimulation(after, wakeAt).state).toEqual(after);
    let stepped = before;
    for (let t = now; t < wakeAt; t += 7_000) stepped = advanceSimulation(stepped, t).state;
    stepped = advanceSimulation(stepped, wakeAt).state;
    expect(stepped.buildings).toEqual(after.buildings);
    expect(stepped.structures).toEqual(after.structures);
    expect(stepped.workers).toEqual(after.workers);
    expect(stepped.plots).toEqual(after.plots);
    expect(stepped.warehouse).toEqual(after.warehouse);
    expect(stepped.coins).toEqual(after.coins);
  });

  it('pays no rewards by itself and keeps claimed tasks claimed', () => {
    expect(after.coins).toBe(before.coins);
    expect(after.xp).toBe(before.xp);
    expect(after.stats.questsClaimed).toBe(before.stats.questsClaimed);
    let s = refreshDaily(before, now);
    const id = s.quests.daily.items[0]!.id;
    s = { ...s, quests: { ...s.quests, daily: { ...s.quests.daily, items: s.quests.daily.items.map((q) => (q.id === id ? { ...q, progress: 999 } : q)) } } };
    s = ok(claimDaily(s, id));
    const slept = advanceSimulation(s, wakeAt).state;
    // A night of game time is minutes of real time: the same calendar day, so the same tasks.
    expect(dayKey(wakeAt)).toBe(dayKey(now));
    expect(slept.quests.daily.items.find((q) => q.id === id)!.claimed).toBe(true);
    expect(claimDaily(slept, id).ok).toBe(false);
    expect(validateGameState(slept).ok).toBe(true);
  });
});

describe('rain while sleeping waters crops', () => {
  it('rain during the night waters a crop planted before bed, which then harvests at good quality', () => {
    // Find a night that is dry at bedtime but rains before morning.
    let night: number | null = null;
    for (let d = 0; d < 400 && night === null; d++) {
      const start = at(22) + d * DAY_MS;
      if (!rainedOn('tropical-lowland', start - WEATHER_SLOT_MS, start) && rainedOn('tropical-lowland', start, start + msUntilWake(start))) night = start;
    }
    expect(night, 'a rainy night exists within 400 game days').not.toBeNull();
    const plantedAt = night!;
    // Pineapple takes 10 minutes (v1.8): it finishes a little after waking.
    const plot = { id: 'plot-0-0', state: { kind: 'planted' as const, cropId: 'pineapple', plantedAt, wateredAt: null, fertilized: false } };
    const wake = plantedAt + msUntilWake(plantedAt);
    const ready = plantedAt + getCrop('pineapple')!.growthDurationSec * 1000;
    expect(ready).toBeGreaterThan(wake);
    expect(isWatered(plot, plantedAt)).toBe(false);
    expect(isWatered(plot, wake)).toBe(true);
    const r = harvestPlot(plot, createContainer(12), ready);
    expect(r.ok && r.harvest?.quality).toBe('good');
  });
});

describe('bedtime', () => {
  it('bed is available from 18:00 until 06:00 only', () => {
    expect(canSleep(at(17.99)).ok).toBe(false);
    expect(canSleep(at(18)).ok).toBe(true);
    expect(canSleep(at(23.5)).ok).toBe(true);
    expect(canSleep(at(2)).ok).toBe(true);
    expect(canSleep(at(5.99)).ok).toBe(true);
    expect(canSleep(at(6)).ok).toBe(false);
    expect(canSleep(at(12))).toMatchObject({ ok: false, availableInMs: 6 * HOUR });
  });

  it('a sleep skips at most 12 game hours, and you cannot sleep again until evening', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const now = at(h);
      if (!canSleep(now).ok) continue;
      const ms = msUntilWake(now);
      expect(ms).toBeLessThanOrEqual(12 * HOUR);
      expect(canSleep(now + ms).ok).toBe(false);
    }
  });
});
