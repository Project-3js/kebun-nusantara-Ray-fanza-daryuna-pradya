import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createNewGameState, type GameState } from '../../src/game/state';
import { SaveManager, SaveValidationError } from '../../src/persistence/SaveManager';
import { SCHEMA_VERSION, checksumOf } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;
const managers: SaveManager[] = [];

function manager(factory = new IDBFactory(), extra: ConstructorParameters<typeof SaveManager>[0] = {}): SaveManager {
  const m = new SaveManager({ factory, dbName: 'test', ...extra });
  managers.push(m);
  return m;
}

afterEach(() => {
  for (const m of managers.splice(0)) m.close();
});

function withTilledPlot(state: GameState): GameState {
  return { ...state, plots: state.plots.map((p, i) => (i === 0 ? { ...p, state: { kind: 'tilled' as const } } : p)) };
}

describe('SaveManager (IndexedDB)', () => {
  it('reports an empty database', async () => {
    const m = manager();
    expect(await m.load()).toEqual({ status: 'empty' });
    expect(await m.metadata()).toBeNull();
  });

  it('round-trips a game state exactly', async () => {
    const m = manager();
    const state = withTilledPlot(createNewGameState(T0));
    await m.save(state, T0 + 10);
    const loaded = await m.load();
    expect(loaded).toEqual({ status: 'ok', state, savedAt: T0 + 10, recoveredFromBackup: false });
    expect(await m.metadata()).toEqual({ savedAt: T0 + 10 });
  });

  it('keeps the previous good save as a backup', async () => {
    const m = manager();
    const first = createNewGameState(T0);
    const second = withTilledPlot(first);
    await m.save(first, T0 + 1);
    await m.save(second, T0 + 2);
    const backup = await m.readRecord('backup');
    expect(backup?.data).toEqual(first);
    expect(backup?.savedAt).toBe(T0 + 1);
  });

  it('falls back to the backup when the main save is damaged', async () => {
    const m = manager();
    const first = createNewGameState(T0);
    await m.save(first, T0 + 1);
    await m.save(withTilledPlot(first), T0 + 2);
    const main = (await m.readRecord('main'))!;
    await m.writeRecord({ ...main, data: { ...(main.data as object), playTimeSec: -50 } });
    const loaded = await m.load();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.recoveredFromBackup).toBe(true);
      expect(loaded.state).toEqual(first);
    }
  });

  it('reports corruption, rather than crashing, when both saves are unreadable', async () => {
    const m = manager();
    await m.writeRecord({ slot: 'main', schemaVersion: SCHEMA_VERSION, appVersion: 'x', savedAt: 1, checksum: 'bad', data: { nonsense: true } });
    await m.writeRecord({ slot: 'backup', schemaVersion: SCHEMA_VERSION, appVersion: 'x', savedAt: 1, checksum: checksumOf({ a: 1 }), data: { a: 1 } });
    const loaded = await m.load();
    expect(loaded.status).toBe('corrupted');
  });

  it('refuses to overwrite a valid save with an invalid state', async () => {
    const m = manager();
    const good = createNewGameState(T0);
    await m.save(good, T0 + 1);
    const bad = { ...good, backpack: { capacity: 12, stacks: [{ itemId: 'corn', quantity: -3 }] } };
    await expect(m.save(bad, T0 + 2)).rejects.toBeInstanceOf(SaveValidationError);
    const loaded = await m.load();
    expect(loaded.status === 'ok' && loaded.state).toEqual(good);
    expect(loaded.status === 'ok' && loaded.savedAt).toBe(T0 + 1);
  });

  it('serializes concurrent saves so the last one wins', async () => {
    const m = manager();
    const states = [0, 1, 2, 3, 4].map((i) => ({ ...createNewGameState(T0), playTimeSec: i }));
    await Promise.all(states.map((s, i) => m.save(s, T0 + i)));
    const loaded = await m.load();
    expect(loaded.status === 'ok' && loaded.state.playTimeSec).toBe(4);
  });

  it('persists across reopening the database (like a page reload)', async () => {
    const factory = new IDBFactory();
    const a = manager(factory);
    await a.save(withTilledPlot(createNewGameState(T0)), T0 + 5);
    a.close();
    const b = manager(factory);
    const loaded = await b.load();
    expect(loaded.status === 'ok' && loaded.state.plots[0]?.state.kind).toBe('tilled');
  });

  it('migrates saves written by an older schema version on load', async () => {
    const factory = new IDBFactory();
    const v1 = manager(factory);
    const state = createNewGameState(T0);
    await v1.save(state, T0);
    v1.close();
    const v2 = manager(factory, {
      schemaVersion: 2,
      migrations: { 1: (d) => ({ ...d, playTimeSec: 123 }) },
    });
    const loaded = await v2.load();
    expect(loaded.status === 'ok' && loaded.state.playTimeSec).toBe(123);
  });

  it('stores settings and sanitizes bad values', async () => {
    const m = manager();
    expect(await m.loadSettings()).toEqual({ graphicsQuality: 'auto', cameraSensitivity: 1, invertCameraY: false });
    await m.saveSettings({ graphicsQuality: 'low', cameraSensitivity: 1.4, invertCameraY: true });
    expect(await m.loadSettings()).toEqual({ graphicsQuality: 'low', cameraSensitivity: 1.4, invertCameraY: true });
  });
});
