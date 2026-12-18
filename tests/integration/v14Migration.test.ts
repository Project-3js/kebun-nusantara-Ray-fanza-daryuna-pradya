import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { beforeV14, expectedTutorial, type SavedTutorial } from './v14Changes';
import { SaveManager } from '../../src/persistence/SaveManager';
import { PADDY_GIFT, SCHEMA_VERSION, type SaveRecord } from '../../src/persistence/schema';
import { countItem } from '../../src/inventory/inventory';
import { currentTutorialStep, recordTutorialEvent } from '../../src/tutorial/tutorial';

/**
 * Written by the real v1.3 build (app 1.3.0, schema 8): a new farm played to the harvest step
 * of the v1.3 tutorial (step 10 of 16): corn tilled, planted and watered on plot 0.
 */
const V13 = JSON.parse(readFileSync(new URL('../fixtures/v1.3-save.json', import.meta.url), 'utf8')) as SaveRecord;

describe('v1.3 → v1.4 (schema 9: the rice paddies)', () => {
  it('loads a real v1.3 save: everything kept, six paddies added, rice seedlings given, the harvest next', async () => {
    expect([V13.schemaVersion, V13.appVersion]).toEqual([8, '1.3.0']);
    const old = V13.data as Record<string, unknown> & { plots: unknown[]; tutorial: { stepIndex: number; seen: string[] } };
    expect(old.plots).toHaveLength(34);
    expect(old.tutorial).toMatchObject({ status: 'active', stepIndex: 9 });
    const m = new SaveManager({ factory: new IDBFactory(), dbName: 'v13' });
    await m.writeRecord({ ...V13, slot: 'main' });
    const loaded = await m.load();
    if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
    const state = loaded.state;
    // Everything else exactly as saved.
    const kept = beforeV14(state, old.plots.length);
    for (const key of Object.keys(old)) if (key !== 'tutorial') expect(kept[key], key).toEqual(old[key]);
    expect(Object.keys(state).sort()).toEqual([...Object.keys(old), 'fishing'].sort());
    expect(state.plots).toHaveLength(40);
    expect(countItem(state.backpack, PADDY_GIFT.itemId)).toBe(PADDY_GIFT.quantity);
    // The corn from v1.3 is still growing, and still counts as watered.
    expect(state.plots[0]!.state).toMatchObject({ kind: 'planted', cropId: 'corn' });
    expect((state.plots[0]!.state as { wateredAt: number | null }).wateredAt).not.toBeNull();
    // The farmer was about to harvest (v1.4 showed the paddies first); since v1.12 the core
    // tutorial carries on at the harvest itself.
    expect(state.tutorial).toEqual(expectedTutorial({ tutorial: old.tutorial as SavedTutorial['tutorial'], schema: 8 }));
    expect(currentTutorialStep(state.tutorial)?.id).toBe('harvest');
    expect(currentTutorialStep(recordTutorialEvent(state.tutorial, 'harvested'))?.id).toBe('sell');
    // Saving again writes schema 9, and a reload is the same farm.
    await m.save(state, (old.lastSeenAt as number) + 1000);
    expect((await m.readRecord('main'))?.schemaVersion).toBe(SCHEMA_VERSION);
    const again = await m.load();
    m.close();
    if (again.status !== 'ok') throw new Error('reload failed');
    expect(again.state.plots).toEqual(state.plots);
    expect(again.state.tutorial).toEqual(state.tutorial);
  });
});
