import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { beforeV14, expectedTutorial, type SavedTutorial } from './v14Changes';
import { SaveManager } from '../../src/persistence/SaveManager';
import { SCHEMA_VERSION, type SaveRecord } from '../../src/persistence/schema';
import { currentTutorialStep } from '../../src/tutorial/tutorial';

const fixture = (name: string): SaveRecord => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as SaveRecord;
/**
 * Written by the real v1.2 build (app 1.2.0, schema 7): a new farm played to step 5 of the old
 * ten-step tutorial (“Water it”) — tilled and planted on plot 0, walked, turned the camera.
 */
const V12 = fixture('v1.2-save.json');

async function load(record: SaveRecord, db: string) {
  const m = new SaveManager({ factory: new IDBFactory(), dbName: db });
  await m.writeRecord({ ...record, slot: 'main' });
  const loaded = await m.load();
  if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
  return { m, state: loaded.state };
}

describe('v1.2 → v1.3 → v1.4 (schemas 8 and 9: the guided tutorial, the paddies)', () => {
  it('loads a real v1.2 save mid-tutorial: everything kept, the tutorial carries on where it was', async () => {
    expect([V12.schemaVersion, V12.appVersion]).toEqual([7, '1.2.0']);
    const old = V12.data as Record<string, unknown> & { tutorial: { stepIndex: number; seen: string[] } };
    expect(old.tutorial).toMatchObject({ status: 'active', stepIndex: 4 });
    const { m, state } = await load(V12, 'v12');
    // Every field but the tutorial's step number (and v1.4's paddies and seedlings) is exactly as saved.
    const kept = beforeV14(state, (old.plots as unknown[]).length);
    for (const key of Object.keys(old)) if (key !== 'tutorial') expect(kept[key], key).toEqual(old[key]);
    expect(Object.keys(state).sort()).toEqual([...Object.keys(old), 'fishing'].sort());
    expect(state.tutorial.status).toBe('active');
    // The player was about to water (v1.2's step 4): since v1.12, the core tutorial carries on at
    // watering (walked, hoed, planted; the seeds count as chosen).
    expect(state.tutorial).toEqual(expectedTutorial({ tutorial: old.tutorial as SavedTutorial['tutorial'], schema: 7 }));
    expect(state.tutorial.seen).toEqual(['intro', 'moved', 'tilled', 'seedChosen', 'planted']);
    expect(currentTutorialStep(state.tutorial)?.id).toBe('water');
    // The corn planted in v1.2 is still there.
    expect(state.plots[0]!.state).toMatchObject({ kind: 'planted', cropId: 'corn' });
    // Saving again writes the new schema, and a reload gives the same tutorial.
    await m.save(state, (old.lastSeenAt as number) + 1000);
    expect((await m.readRecord('main'))?.schemaVersion).toBe(SCHEMA_VERSION);
    const again = await m.load();
    m.close();
    if (again.status !== 'ok') throw new Error('reload failed');
    expect(again.state.tutorial).toEqual(state.tutorial);
  });

  it('older saves (v1.1, v1.0) still load through every step, at the start of the tutorial they were at', async () => {
    for (const name of ['v1.1-save.json', 'v1.0-save.json']) {
      const record = fixture(name);
      const { m, state } = await load(record, name);
      expect((record.data as { tutorial: { stepIndex: number } }).tutorial.stepIndex).toBe(0);
      // Activities done before are remembered (hoed, planted, so the seeds were chosen, watered);
      // the welcome comes first.
      expect(currentTutorialStep(state.tutorial)?.id).toBe('intro');
      expect(state.tutorial.seen).toEqual(['tilled', 'seedChosen', 'planted', 'watered']);
      m.close();
    }
  });
});
