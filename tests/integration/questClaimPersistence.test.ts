import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { DAILY_POOL } from '../../src/config/quests';
import { createNewGameState } from '../../src/game/state';
import { claimDaily, dayKey, refreshDaily } from '../../src/quests/quests';
import { SaveManager } from '../../src/persistence/SaveManager';

const T0 = new Date(2026, 11, 1, 10, 0, 0).getTime();

describe('claimed quests across reloads', () => {
  it('stay claimed after saving and reloading, and can’t be claimed again', async () => {
    const factory = new IDBFactory();
    const base = createNewGameState(T0);
    const s = { ...base, quests: { ...base.quests, daily: { day: dayKey(T0), items: [{ id: 'daily-water', progress: 6, claimed: false }, { id: 'daily-harvest', progress: 4, claimed: false }] } } };
    const claimed = claimDaily(s, 'daily-water');
    if (!claimed.ok) throw new Error(claimed.message);

    const m = new SaveManager({ factory, dbName: 'claims' });
    await m.save(claimed.state, T0 + 1000);
    m.close();

    const reopened = new SaveManager({ factory, dbName: 'claims' });
    const loaded = await reopened.load();
    reopened.close();
    if (loaded.status !== 'ok') throw new Error('load failed');
    // The same day: refreshing keeps today’s list exactly as saved.
    const after = refreshDaily(loaded.state, T0 + 60_000);
    expect(after.quests.daily.items).toEqual([
      { id: 'daily-water', progress: 6, claimed: true },
      { id: 'daily-harvest', progress: 4, claimed: false },
    ]);
    expect(after.coins).toBe(s.coins + DAILY_POOL.find((d) => d.id === 'daily-water')!.reward.coins);
    expect(claimDaily(after, 'daily-water')).toEqual({ ok: false, message: 'Already claimed today.' });
    expect(claimDaily(after, 'daily-harvest')).toEqual({ ok: false, message: 'Not finished yet.' });
  });
});
