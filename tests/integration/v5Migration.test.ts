import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { convertLegacyXp, legacyXpForLevel } from '../../src/config/progression';
import { createNewGameState } from '../../src/game/state';
import { levelForXp } from '../../src/progression/progression';
import { SaveManager } from '../../src/persistence/SaveManager';
import { checksumOf } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;

describe('v4 → v5 migration (Phase 5 XP curve)', () => {
  it('keeps the player’s level and claimed rewards valid', async () => {
    const factory = new IDBFactory();
    // A Phase 4 player halfway through level 7 on the old curve, with level 7 rewards paid.
    const oldXp = Math.floor((legacyXpForLevel(7) + legacyXpForLevel(8)) / 2);
    const v4 = { ...createNewGameState(T0), xp: oldXp, levelRewardsClaimed: 7, coins: 1234 };
    const m = new SaveManager({ factory, dbName: 'v4' });
    await m.writeRecord({ slot: 'main', schemaVersion: 4, appVersion: '0.4.0', savedAt: T0, checksum: checksumOf(v4), data: v4 });
    const loaded = await m.load();
    m.close();
    if (loaded.status !== 'ok') throw new Error(JSON.stringify(loaded));
    expect(loaded.state.xp).toBe(convertLegacyXp(oldXp));
    expect(levelForXp(loaded.state.xp)).toBe(7);
    expect(loaded.state.levelRewardsClaimed).toBe(7);
    expect(loaded.state.coins).toBe(1234);
  });
});
