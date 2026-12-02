import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/config/environment';
import { GameClock } from '../../src/core/clock';
import { dayPhase } from '../../src/environment/environment';
import { advanceSimulation } from '../../src/game/simulation';
import { createNewGameState } from '../../src/game/state';
import { applyDeltas, createContainer } from '../../src/inventory/inventory';
import { queueRecipe } from '../../src/economy/production';
import { msUntilWake } from '../../src/sleep/sleep';
import { SaveManager } from '../../src/persistence/SaveManager';

describe('sleeping, saving and reloading', () => {
  it('keeps the farm’s later time and processes nothing twice after a reload', async () => {
    let device = Math.ceil(1_800_000_000_000 / DAY_MS) * DAY_MS + 22 * (DAY_MS / 24);
    const clock = new GameClock(() => device);
    clock.useFarm(0, 0);
    const bag = applyDeltas(createContainer(12), [{ itemId: 'corn', delta: 9 }]);
    if (!bag.ok) throw new Error(bag.error);
    let s = { ...createNewGameState(clock.now()), backpack: bag.container };
    const queued = queueRecipe(s, 'corn-mill', 'corn-flour', clock.now());
    if (!queued.ok) throw new Error(queued.message);
    s = queued.state;

    // Sleep: the farm clock moves to 06:00 and the simulation runs once.
    const wake = clock.advance(msUntilWake(clock.now()));
    expect(dayPhase(wake)).toBe(0.25);
    s = advanceSimulation(s, wake).state;
    s = { ...s, lastSeenAt: clock.lastSeenAt, clockOffsetMs: clock.offsetMs };
    const factory = new IDBFactory();
    const m = new SaveManager({ factory, dbName: 'sleep' });
    await m.save(s, wake);

    // Reopen on the same device a moment later: the farm’s time is still after waking.
    device += 1000;
    const loaded = await m.load();
    m.close();
    if (loaded.status !== 'ok') throw new Error('load failed');
    expect(loaded.state).toEqual(s);
    const reopened = new GameClock(() => device);
    reopened.useFarm(loaded.state.clockOffsetMs, loaded.state.lastSeenAt);
    expect(reopened.now()).toBe(wake + 1000);
    const again = advanceSimulation(loaded.state, reopened.now()).state;
    expect(again.buildings).toEqual(s.buildings);
    expect(again.coins).toBe(s.coins);
  });
});
