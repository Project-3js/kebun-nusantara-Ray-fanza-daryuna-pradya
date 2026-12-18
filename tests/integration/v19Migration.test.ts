import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { regionAt } from '../../src/config/worldMap';
import type { GameState } from '../../src/game/state';
import { SaveManager } from '../../src/persistence/SaveManager';
import { SCHEMA_VERSION, type SaveRecord } from '../../src/persistence/schema';
import { beforeV19 } from './v14Changes';

const fixture = (name: string): SaveRecord => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as SaveRecord;
/**
 * Written by the real v1.8.0 build (schema 10): every region open, a level-2 chicken coop with
 * three hens and four eggs where v1.9's tea house now stands, a wooden fence where v1.9's kali
 * now runs, and a stone path elsewhere. The v1.8 game loaded it (checking every building),
 * played on and saved it.
 */
const V18 = fixture('v1.8-save.json');

describe('v1.8 → v1.9 (schema 11: the region workshops, room for the kali)', () => {
  it('loads a real v1.8 save: the workshops added, the coop moved with its hens, the fence put away', async () => {
    expect([V18.schemaVersion, V18.appVersion]).toEqual([10, '1.8.0']);
    const old = V18.data as GameState;
    const m = new SaveManager({ factory: new IDBFactory(), dbName: 'v18' });
    await m.writeRecord({ ...V18, slot: 'main' });
    const loaded = await m.load();
    if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
    const s = loaded.state;
    // The three workshops, not built; the mill and the kitchen as they were.
    const { structures, storedStructures, ...rest } = beforeV19(s, { tutorial: old.tutorial, schema: 10 }) as unknown as GameState;
    const { structures: oldStructures, storedStructures: oldStored, ...restBefore } = old;
    expect(rest).toEqual(restBefore);
    // The coop: moved a few metres, still in the highlands, hens and eggs and level kept.
    const coop = structures.find((x) => x.id === 'structure-1')!;
    const was = oldStructures.find((x) => x.id === 'structure-1')!;
    expect(coop.house).toEqual(was.house);
    expect([coop.gx, coop.gz]).not.toEqual([was.gx, was.gz]);
    expect(Math.hypot(coop.gx - was.gx, coop.gz - was.gz)).toBeLessThan(8);
    expect(regionAt(coop.gx + 1.5, coop.gz + 1.5)).toBe('highland-plantation');
    // The fence across the kali, put away to place again; the path untouched.
    expect(structures.find((x) => x.id === 'structure-2')).toBeUndefined();
    expect(storedStructures).toEqual({ ...oldStored, 'wood-fence': 1 });
    expect(structures.find((x) => x.id === 'structure-3')).toEqual(oldStructures.find((x) => x.id === 'structure-3'));
    // Saved again as schema 11, and loaded again unchanged.
    await m.save(s, (old.lastSeenAt as number) + 1000);
    expect((await m.readRecord('main'))?.schemaVersion).toBe(SCHEMA_VERSION);
    const again = await m.load();
    expect(again.status === 'ok' && again.state.structures).toEqual(structures);
    m.close();
  });
});
