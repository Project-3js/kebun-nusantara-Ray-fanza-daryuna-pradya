import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/game/state';
import { SaveManager } from '../../src/persistence/SaveManager';
import { SCHEMA_VERSION, checksumOf, type SaveRecord } from '../../src/persistence/schema';
import { TUTORIAL_STEPS, currentTutorialStep } from '../../src/tutorial/tutorial';

const fixture = (name: string): SaveRecord => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as SaveRecord;
/**
 * Written by the real v1.11 build (schema 12): a new farm with its eighteen-step tutorial played
 * to step 6 (welcome, walk, look around, till, plant done; "Your tools" showing), corn planted.
 */
const V111 = fixture('v1.11-save.json');

describe('v1.11 → v1.12 (schema 13: the core tutorial)', () => {
  it('loads a real v1.11 save in the middle of the tutorial: it carries on at watering, everything else kept', async () => {
    expect([V111.schemaVersion, V111.appVersion]).toEqual([12, '1.11.0']);
    const old = V111.data as GameState;
    expect(old.tutorial).toEqual({ status: 'active', stepIndex: 5, seen: ['intro', 'moved', 'camera', 'tilled', 'planted'] });
    const m = new SaveManager({ factory: new IDBFactory(), dbName: 'v111' });
    await m.writeRecord({ ...V111, slot: 'main' });
    const loaded = await m.load();
    if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
    // Walked, hoed and planted (having planted, the seeds were chosen): watering is next.
    expect(loaded.state.tutorial).toEqual({ status: 'active', stepIndex: TUTORIAL_STEPS.findIndex((s) => s.id === 'water'), seen: ['intro', 'moved', 'tilled', 'seedChosen', 'planted'] });
    expect(currentTutorialStep(loaded.state.tutorial)?.id).toBe('water');
    // Nothing else changes.
    expect({ ...loaded.state, tutorial: old.tutorial }).toEqual(old);
    await m.save(loaded.state, Date.now());
    const again = await m.load();
    expect(again.status === 'ok' && again.state.tutorial).toEqual(loaded.state.tutorial);
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(13);
  });

  it('a finished or skipped tutorial stays finished, with what it had seen', async () => {
    for (const status of ['completed', 'skipped'] as const) {
      const data = { ...(V111.data as GameState), tutorial: { status, stepIndex: 18, seen: ['intro', 'moved', 'camera', 'tilled', 'planted', 'watered', 'harvested', 'sold'] } };
      const m = new SaveManager({ factory: new IDBFactory(), dbName: `v111-${status}` });
      await m.writeRecord({ ...V111, slot: 'main', data, checksum: checksumOf(data) });
      const loaded = await m.load();
      if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
      expect(loaded.state.tutorial).toEqual({ status, stepIndex: TUTORIAL_STEPS.length, seen: ['intro', 'moved', 'tilled', 'planted', 'watered', 'harvested', 'sold'] });
      expect(currentTutorialStep(loaded.state.tutorial)).toBeNull();
    }
  });
});
