import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { getAnimal } from '../../src/config/livestock';
import { xpForLevel } from '../../src/config/progression';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer } from '../../src/inventory/inventory';
import { advanceAllHouses, buyAnimal, feedAnimals } from '../../src/livestock/animals';
import { placeStructure } from '../../src/structures/placement';
import { SaveManager } from '../../src/persistence/SaveManager';
import { checksumOf } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;

function must(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  return r.state;
}

describe('structures and animals in saves', () => {
  it('migrates a Phase 3 save: queued jobs keep their durations, no structures yet', async () => {
    const factory = new IDBFactory();
    const v3: Record<string, unknown> = { ...createNewGameState(T0) };
    for (const k of ['structures', 'structureSeq', 'storedStructures', 'backpackLevel']) delete v3[k];
    v3.buildings = (v3.buildings as Array<Record<string, unknown>>).map((b, i) => (i === 0 ? { ...b, queue: [{ id: 'job-1', recipeId: 'corn-flour', startedAt: T0, blockedAt: null }] } : b));
    v3.jobSeq = 1;
    const m = new SaveManager({ factory, dbName: 'v3' });
    await m.writeRecord({ slot: 'main', schemaVersion: 3, appVersion: '0.3.0', savedAt: T0, checksum: checksumOf(v3), data: v3 });
    const loaded = await m.load();
    m.close();
    if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
    expect(loaded.state.buildings[0]!.queue[0]!.durationMs).toBe(60_000);
    expect(loaded.state.structures).toEqual([]);
    expect(loaded.state.backpackLevel).toBe(1);
  });

  it('round-trips placed structures and animals, and produces offline exactly once', async () => {
    const factory = new IDBFactory();
    const r = applyDeltas(createContainer(12), [{ itemId: 'corn', delta: 5 }]);
    if (!r.ok) throw new Error(r.error);
    let s: GameState = { ...createNewGameState(T0), coins: 3000, xp: xpForLevel(4), levelRewardsClaimed: 4, backpack: r.container };
    s = must(placeStructure(s, 'chicken-coop', 24, -10, 0));
    s = must(placeStructure(s, 'torch', 28, -10, 1));
    const id = s.structures[0]!.id;
    s = must(buyAnimal(s, id));
    s = must(buyAnimal(s, id));
    s = must(feedAnimals(s, id, T0));
    const m = new SaveManager({ factory, dbName: 'structures' });
    await m.save(s, T0);
    const loaded = await m.load();
    if (loaded.status !== 'ok') throw new Error('load failed');
    expect(loaded.state).toEqual(s);

    const later = T0 + 10 * getAnimal('chicken')!.durationSec * 1000;
    const first = advanceAllHouses(loaded.state, later);
    expect(first.produced).toBe(2);
    await m.save(first.state, later);
    const again = await m.load();
    m.close();
    if (again.status !== 'ok') throw new Error('reload failed');
    expect(advanceAllHouses(again.state, later + 1e7).produced).toBe(0);
    expect(countItem(again.state.structures[0]!.house!.storage, 'egg')).toBe(2);
  });
});
