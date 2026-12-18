import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { beforeV14, type SavedTutorial } from './v14Changes';
import { CAN_CAPACITY } from '../../src/farming/wateringCan';
import { SaveManager } from '../../src/persistence/SaveManager';
import { SCHEMA_VERSION, type SaveRecord } from '../../src/persistence/schema';

/** Saves written by the real builds, captured from the browser. */
const fixture = (name: string): SaveRecord => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as SaveRecord;
/** v1.1 (app 1.1.0, schema 6): a new farm with plot 0 tilled, planted with corn and watered. */
const V11 = fixture('v1.1-save.json');
/** v1.0 (app 0.5.2, schema 5). */
const V10 = fixture('v1.0-save.json');

async function load(record: SaveRecord, db: string) {
  const m = new SaveManager({ factory: new IDBFactory(), dbName: db });
  await m.writeRecord({ ...record, slot: 'main' });
  const loaded = await m.load();
  if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
  return { m, state: loaded.state };
}

describe('v1.1 → v1.2 (schema 7: the watering can)', () => {
  it('loads a real v1.1 save, keeps every bit of progress, and hands the farmer a full can', async () => {
    expect([V11.schemaVersion, V11.appVersion]).toEqual([6, '1.1.0']);
    const { m, state } = await load(V11, 'v11');
    const old = V11.data as Record<string, unknown>;
    const kept = beforeV14(state, (old.plots as unknown[]).length, { tutorial: old.tutorial as SavedTutorial['tutorial'], schema: 6 });
    for (const key of Object.keys(old)) expect(kept[key], key).toEqual(old[key]);
    expect(Object.keys(state).sort()).toEqual([...Object.keys(old), 'wateringCan', 'fishing'].sort());
    expect(state.wateringCan).toEqual({ water: CAN_CAPACITY });
    // The watering done in v1.1 still counts.
    expect(state.plots[0]!.state).toMatchObject({ kind: 'planted', cropId: 'corn' });
    expect((state.plots[0]!.state as { wateredAt: number | null }).wateredAt).not.toBeNull();
    // Saving again writes the new schema.
    await m.save(state, (old.lastSeenAt as number) + 1000);
    expect((await m.readRecord('main'))?.schemaVersion).toBe(SCHEMA_VERSION);
    m.close();
  });

  it('loads a real v1.0 save through both steps (nature, then the can)', async () => {
    const { m, state } = await load(V10, 'v10');
    const old = V10.data as Record<string, unknown>;
    const kept = beforeV14(state, (old.plots as unknown[]).length, { tutorial: old.tutorial as SavedTutorial['tutorial'], schema: 5 });
    for (const key of Object.keys(old)) expect(kept[key], key).toEqual(old[key]);
    expect(state.nature).toEqual({ trees: {}, weeds: {} });
    expect(state.wateringCan).toEqual({ water: CAN_CAPACITY });
    m.close();
  });

  it('keeps the water level through save and reload', async () => {
    const { m, state } = await load(V11, 'level');
    const now = (V11.data as { lastSeenAt: number }).lastSeenAt + 5000;
    await m.save({ ...state, wateringCan: { water: 3 } }, now);
    const again = await m.load();
    m.close();
    if (again.status !== 'ok') throw new Error('reload failed');
    expect(again.state.wateringCan).toEqual({ water: 3 });
  });
});
