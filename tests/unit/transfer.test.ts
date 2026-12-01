import { describe, expect, it } from 'vitest';
import { xpForLevel } from '../../src/config/progression';
import { createNewGameState } from '../../src/game/state';
import { SCHEMA_VERSION, checksumOf, type SaveRecord } from '../../src/persistence/schema';
import { SAVE_FILE_FORMAT, exportSaveText, parseSaveText } from '../../src/persistence/transfer';

const T0 = 1_700_000_000_000;

function record(data: unknown, schemaVersion = SCHEMA_VERSION): SaveRecord {
  return { slot: 'main', schemaVersion, appVersion: 'x', savedAt: T0, checksum: checksumOf(data), data };
}

describe('save files', () => {
  it('round-trip a farm exactly', () => {
    const state = { ...createNewGameState(T0), coins: 777, xp: xpForLevel(4), levelRewardsClaimed: 4 };
    const r = parseSaveText(exportSaveText(record(state), T0 + 5));
    expect(r.ok && r.state).toEqual(state);
    expect(r.ok && r.summary).toEqual({ level: 4, coins: 777, savedAt: T0 });
  });

  it('reject files that aren’t saves, were edited, or are damaged', () => {
    expect(parseSaveText('not json').ok).toBe(false);
    expect(parseSaveText(JSON.stringify({ format: 'something-else', record: {} })).ok).toBe(false);
    const file = JSON.parse(exportSaveText(record(createNewGameState(T0)), T0));
    file.record.data.coins = 999_999;
    expect(parseSaveText(JSON.stringify(file))).toEqual({ ok: false, message: 'The save file has been changed or damaged, so it can’t be loaded.' });
  });

  it('reject saves that fail validation even with a matching checksum', () => {
    const bad = { ...createNewGameState(T0), coins: -5 };
    expect(parseSaveText(exportSaveText(record(bad), T0)).ok).toBe(false);
  });

  it('upgrade saves from older versions, and refuse ones from newer versions', () => {
    const v3: Record<string, unknown> = { ...createNewGameState(T0) };
    for (const k of ['structures', 'structureSeq', 'storedStructures', 'backpackLevel']) delete v3[k];
    const old = parseSaveText(exportSaveText(record(v3, 3), T0));
    expect(old.ok && old.state.backpackLevel).toBe(1);
    const future = parseSaveText(exportSaveText(record(createNewGameState(T0), SCHEMA_VERSION + 1), T0));
    expect(future).toMatchObject({ ok: false, message: 'This save is from a newer version of the game. Update the game first.' });
  });

  it('marks its format', () => {
    expect(JSON.parse(exportSaveText(record(createNewGameState(T0)), T0)).format).toBe(SAVE_FILE_FORMAT);
  });
});
