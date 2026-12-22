import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/game/state';
import { SaveManager } from '../../src/persistence/SaveManager';
import { SCHEMA_VERSION, type SaveRecord } from '../../src/persistence/schema';
import { beforeV110 } from './v14Changes';

const fixture = (name: string): SaveRecord => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as SaveRecord;
/**
 * Written by the real v1.9.1 build (schema 11): the v1.8 farm of v1.8-save.json, loaded by
 * v1.9.1 (the workshops added, the coop moved), played on a little and saved.
 */
const V191 = fixture('v1.9.1-save.json');

describe('v1.9.1 → v1.10 (schema 12: fishing)', () => {
  it('loads a real v1.9.1 save: everything kept, nothing caught yet, and saves it as schema 12', async () => {
    expect([V191.schemaVersion, V191.appVersion]).toEqual([11, '1.9.1']);
    const old = V191.data as GameState;
    const m = new SaveManager({ factory: new IDBFactory(), dbName: 'v191' });
    await m.writeRecord({ ...V191, slot: 'main' });
    const loaded = await m.load();
    if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
    expect(beforeV110(loaded.state, { tutorial: old.tutorial, schema: 11 })).toEqual(old);
    expect(loaded.state.fishing).toEqual({ caught: {}, day: -1, bySpot: {} });
    await m.save(loaded.state, Date.now());
    const again = await m.load();
    expect(again.status === 'ok' && again.state.fishing).toEqual({ caught: {}, day: -1, bySpot: {} });
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(12);
  });
});
