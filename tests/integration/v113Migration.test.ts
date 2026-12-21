import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAIN_QUESTS } from '../../src/config/quests';
import type { GameState } from '../../src/game/state';
import { SaveManager } from '../../src/persistence/SaveManager';
import { RETIRED_EXPLORE_INDEX, SCHEMA_VERSION, checksumOf, type SaveRecord } from '../../src/persistence/schema';

/** A real save written by the v1.11 build (schema 12), its main quest set to each case. */
const V111 = JSON.parse(readFileSync(new URL('../fixtures/v1.11-save.json', import.meta.url), 'utf8')) as SaveRecord;

/** The main chain as it was until v1.12, by id (the removed quest at its old place). */
const OLD_IDS = [...MAIN_QUESTS.slice(0, RETIRED_EXPLORE_INDEX).map((q) => q.id), 'main-explore', ...MAIN_QUESTS.slice(RETIRED_EXPLORE_INDEX).map((q) => q.id)];

async function loadWithMain(mainIndex: number, mainProgress: number): Promise<GameState> {
  const old = V111.data as GameState;
  const data = { ...old, quests: { ...old.quests, mainIndex, mainProgress } };
  const m = new SaveManager({ factory: new IDBFactory(), dbName: `v113-${mainIndex}` });
  await m.writeRecord({ ...V111, slot: 'main', data, checksum: checksumOf(data) });
  const loaded = await m.load();
  if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
  return loaded.state;
}

describe('v1.12 → v1.13 (schema 14: "Secrets of the lowland" leaves the main quests)', () => {
  it('is gone from the chain, and the chain is one shorter', () => {
    expect(MAIN_QUESTS.some((q) => q.id === 'main-explore')).toBe(false);
    expect(OLD_IDS[RETIRED_EXPLORE_INDEX]).toBe('main-explore');
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(14);
  });

  it('a farm before it keeps its quest and progress', async () => {
    const s = await loadWithMain(3, 1);
    expect(MAIN_QUESTS[s.quests.mainIndex]!.id).toBe(OLD_IDS[3]);
    expect(s.quests.mainProgress).toBe(1);
  });

  it('a farm on it moves on to the next main quest, from the start', async () => {
    const s = await loadWithMain(RETIRED_EXPLORE_INDEX, 1);
    expect(MAIN_QUESTS[s.quests.mainIndex]!.id).toBe('main-highland');
    expect(s.quests.mainProgress).toBe(0);
  });

  it('a farm past it keeps the same quest (one step back in the list), and a finished chain stays finished', async () => {
    for (const old of [RETIRED_EXPLORE_INDEX + 1, OLD_IDS.length - 1]) {
      const s = await loadWithMain(old, 2);
      expect(MAIN_QUESTS[s.quests.mainIndex]!.id).toBe(OLD_IDS[old]);
      expect(s.quests.mainProgress).toBe(2);
    }
    const done = await loadWithMain(OLD_IDS.length, 0);
    expect(done.quests.mainIndex).toBe(MAIN_QUESTS.length);
  });
});
