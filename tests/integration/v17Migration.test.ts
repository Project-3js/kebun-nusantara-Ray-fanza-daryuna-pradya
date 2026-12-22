import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { harvestPlot } from '../../src/farming/farming';
import { peckPlot } from '../../src/farming/birds';
import { countItem, createContainer } from '../../src/inventory/inventory';
import { SaveManager } from '../../src/persistence/SaveManager';
import { SCHEMA_VERSION, type SaveRecord } from '../../src/persistence/schema';
import { beforeV19, type SavedTutorial } from './v14Changes';

const fixture = (name: string): SaveRecord => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as SaveRecord;
/**
 * Written by the real v1.6.1 build (app 1.6.1, schema 9): a new farm with corn growing (watered)
 * on plot 0-0, plot 0-1 tilled, rice growing on paddies 0 (with compost) and 1 (watered by
 * the can, as v1.6 allowed), paddy 3 ploughed; then loaded and saved again by that build.
 */
const V16 = fixture('v1.6-save.json');

async function load(record: SaveRecord, db: string) {
  const m = new SaveManager({ factory: new IDBFactory(), dbName: db });
  await m.writeRecord({ ...record, slot: 'main' });
  const loaded = await m.load();
  if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
  return { m, state: loaded.state };
}

describe('v1.6 → v1.7 (schema 10: what birds ate)', () => {
  it('loads a real v1.6 save unchanged, and saves it as schema 10', async () => {
    expect([V16.schemaVersion, V16.appVersion]).toEqual([9, '1.6.1']);
    const old = V16.data as Record<string, unknown>;
    const { m, state } = await load(V16, 'v16');
    // Every field exactly as saved: schema 10 only adds an optional field (and schema 11 the workshops).
    expect(beforeV19(state, { tutorial: old.tutorial as SavedTutorial['tutorial'], schema: 9 })).toEqual(old);
    expect(state.plots.find((p) => p.id === 'paddy-0')!.state).toMatchObject({ kind: 'planted', cropId: 'rice', fertilized: true });
    expect(state.plots.find((p) => p.id === 'paddy-1')!.state).toMatchObject({ kind: 'planted', cropId: 'rice' });
    expect(state.plots.every((p) => p.state.kind !== 'planted' || p.state.pecked === undefined)).toBe(true);
    await m.save(state, (old.lastSeenAt as number) + 1000);
    expect((await m.readRecord('main'))?.schemaVersion).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(10);
    m.close();
  });

  it('what birds ate is saved and loaded again, and comes off that paddy’s harvest', async () => {
    const { m, state } = await load(V16, 'v16-birds');
    const i = state.plots.findIndex((p) => p.id === 'paddy-0');
    state.plots[i] = peckPlot(state.plots[i]!);
    await m.save(state, state.lastSeenAt + 1000);
    const again = await m.load();
    if (again.status !== 'ok') throw new Error(JSON.stringify(again));
    const paddy = again.state.plots[i]!;
    expect(paddy.state).toMatchObject({ kind: 'planted', cropId: 'rice', pecked: 1 });
    if (paddy.state.kind !== 'planted') return;
    const ready = paddy.state.plantedAt + getCrop('rice')!.growthDurationSec * 1000;
    const eaten = harvestPlot(paddy, createContainer(30), ready);
    const whole = harvestPlot({ ...paddy, state: { ...paddy.state, pecked: undefined } }, createContainer(30), ready);
    if (!eaten.ok || !whole.ok) throw new Error('no harvest');
    expect(countItem(eaten.backpack, 'rice')).toBe(countItem(whole.backpack, 'rice') - 1);
    m.close();
  });
});
