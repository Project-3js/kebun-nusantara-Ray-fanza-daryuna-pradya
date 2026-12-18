import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { beforeV14, type SavedTutorial } from './v14Changes';
import { TREE_SPECIES } from '../../src/config/nature';
import { chopTree, treeStatus } from '../../src/nature/trees';
import { clearWeed, weedStatus } from '../../src/nature/weeds';
import { SaveManager } from '../../src/persistence/SaveManager';
import { SCHEMA_VERSION, type SaveRecord } from '../../src/persistence/schema';

/** A save written by the real v1.0 build (app 0.5.2, schema 5), captured from the browser. */
const V10 = JSON.parse(readFileSync(new URL('../fixtures/v1.0-save.json', import.meta.url), 'utf8')) as SaveRecord;

describe('v1.0 → v1.1', () => {
  it('loads a real v1.0 save, keeps every bit of progress, and adds nature state', async () => {
    expect(V10.schemaVersion).toBe(5);
    expect(V10.appVersion).toBe('0.5.2');
    const factory = new IDBFactory();
    const m = new SaveManager({ factory, dbName: 'v10' });
    await m.writeRecord({ ...V10, slot: 'main' });
    const loaded = await m.load();
    if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
    const s = loaded.state;
    const old = V10.data as Record<string, unknown>;
    const kept = beforeV14(s, (old.plots as unknown[]).length, { tutorial: old.tutorial as SavedTutorial['tutorial'], schema: 5 });
    for (const key of Object.keys(old)) expect(kept[key], key).toEqual(old[key]);
    expect(s.nature).toEqual({ trees: {}, weeds: {} });
    expect(s.plots[0]!.state.kind).toBe('planted');
    // Saving again writes the current schema.
    await m.save(s, (old.lastSeenAt as number) + 1000);
    expect((await m.readRecord('main'))?.schemaVersion).toBe(SCHEMA_VERSION);
    m.close();
  });

  it('keeps chopping progress, stumps and cleared weeds across save and reload', async () => {
    const factory = new IDBFactory();
    const m = new SaveManager({ factory, dbName: 'trees' });
    await m.writeRecord({ ...V10, slot: 'main' });
    const first = await m.load();
    if (first.status !== 'ok') throw new Error('load failed');
    const now = (V10.data as { lastSeenAt: number }).lastSeenAt + 5000;
    let s = first.state;
    for (let i = 0; i < TREE_SPECIES.sengon.hits; i++) {
      const r = chopTree(s, 'woodlot-1', now);
      if (!r.ok) throw new Error(r.message);
      s = r.state;
    }
    const chopped = chopTree(s, 'woodlot-2', now);
    if (!chopped.ok) throw new Error(chopped.message);
    const partial = clearWeed(chopped.state, 'meadow-4', now);
    if (!partial.ok) throw new Error(partial.message);
    await m.save(partial.state, now);
    const again = await m.load();
    m.close();
    if (again.status !== 'ok') throw new Error('reload failed');
    expect(treeStatus(again.state, 'woodlot-1', now)).toMatchObject({ kind: 'stump' });
    expect(treeStatus(again.state, 'woodlot-2', now)).toEqual({ kind: 'standing', hits: 1, total: TREE_SPECIES.sengon.hits });
    expect(weedStatus(again.state, 'meadow-4', now)).toMatchObject({ kind: 'cleared' });
    expect(clearWeed(again.state, 'meadow-4', now).ok).toBe(false);
    expect(again.state).toEqual(partial.state);
  });
});
