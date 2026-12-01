import { describe, expect, it } from 'vitest';
import { DAILY_POOL, MAIN_QUESTS } from '../../src/config/quests';
import { createNewGameState, type GameState } from '../../src/game/state';
import { journalView } from '../../src/game/worldView';
import { applyDeltas, createContainer } from '../../src/inventory/inventory';
import { acceptSide, claimDaily, claimMain, claimSide, dayKey } from '../../src/quests/quests';
import { validateGameState } from '../../src/persistence/schema';

const T0 = new Date(2026, 11, 1, 10, 0, 0).getTime();
const HARVEST = DAILY_POOL.find((d) => d.id === 'daily-harvest')!; // Busy harvest: 8 crops
const DELIVER = DAILY_POOL.find((d) => d.id === 'daily-deliver')!; // Neighbourly: 1 order

/** Today’s daily list with the given progress, as the game stores it. */
function withDaily(items: Array<{ id: string; progress: number; claimed?: boolean }>): GameState {
  const s = createNewGameState(T0);
  return { ...s, quests: { ...s.quests, daily: { day: dayKey(T0), items: items.map((i) => ({ id: i.id, progress: i.progress, claimed: i.claimed ?? false })) } } };
}

function claimFlags(s: GameState, id: string): { claimable: boolean; claimed: boolean | undefined; current: number; target: number } {
  const view = journalView(s, T0);
  if (view.kind !== 'journal') throw new Error('not a journal');
  const q = view.daily.find((d) => d.id === id)!;
  return { claimable: q.claimable, claimed: q.claimed, current: q.current, target: q.target };
}

describe('daily quest claims (reward handler)', () => {
  it('refuses Neighbourly at 0/1 and changes nothing', () => {
    const s = withDaily([{ id: 'daily-deliver', progress: 0 }]);
    expect(claimFlags(s, 'daily-deliver')).toMatchObject({ claimable: false, current: 0, target: 1 });
    const r = claimDaily(s, 'daily-deliver');
    expect(r).toEqual({ ok: false, message: 'Not finished yet.' });
  });

  it('refuses Busy harvest at 4/8 and changes nothing', () => {
    const s = withDaily([{ id: 'daily-harvest', progress: 4 }]);
    expect(claimFlags(s, 'daily-harvest')).toMatchObject({ claimable: false, current: 4, target: 8 });
    expect(claimDaily(s, 'daily-harvest')).toEqual({ ok: false, message: 'Not finished yet.' });
    expect(s.coins).toBe(createNewGameState(T0).coins);
    expect(s.quests.daily.items[0]!.claimed).toBe(false);
  });

  it('pays a completed task once and marks it claimed', () => {
    const s = withDaily([{ id: 'daily-harvest', progress: 8 }]);
    expect(claimFlags(s, 'daily-harvest')).toMatchObject({ claimable: true, current: 8, target: 8 });
    const r = claimDaily(s, 'daily-harvest');
    if (!r.ok) throw new Error(r.message);
    expect(r.state.coins).toBe(s.coins + HARVEST.reward.coins);
    expect(r.state.xp).toBe(s.xp + HARVEST.reward.xp);
    expect(r.state.quests.daily.items[0]!.claimed).toBe(true);
    expect(r.state.stats.questsClaimed).toBe(s.stats.questsClaimed + 1);
    expect(claimFlags(r.state, 'daily-harvest')).toMatchObject({ claimable: false, claimed: true });
    expect(validateGameState(r.state).ok).toBe(true);
  });

  it('refuses a second claim of the same reward', () => {
    const s = withDaily([{ id: 'daily-deliver', progress: 1 }]);
    const first = claimDaily(s, 'daily-deliver');
    if (!first.ok) throw new Error(first.message);
    const second = claimDaily(first.state, 'daily-deliver');
    expect(second).toEqual({ ok: false, message: 'Already claimed today.' });
    expect(first.state.coins).toBe(s.coins + DELIVER.reward.coins);
  });

  it('grants exactly one reward from rapid repeated attempts', () => {
    // As the game does: every attempt runs against the latest state.
    let s = withDaily([{ id: 'daily-harvest', progress: 8 }, { id: 'daily-deliver', progress: 0 }]);
    const start = { coins: s.coins, xp: s.xp, claims: s.stats.questsClaimed };
    let successes = 0;
    for (let i = 0; i < 25; i++) {
      const harvest = claimDaily(s, 'daily-harvest');
      if (harvest.ok) {
        successes += 1;
        s = harvest.state;
      }
      const deliver = claimDaily(s, 'daily-deliver');
      if (deliver.ok) s = deliver.state;
    }
    expect(successes).toBe(1);
    expect(s.coins).toBe(start.coins + HARVEST.reward.coins);
    expect(s.xp).toBe(start.xp + HARVEST.reward.xp);
    expect(s.stats.questsClaimed).toBe(start.claims + 1);
    expect(s.quests.daily.items.find((d) => d.id === 'daily-deliver')!.claimed).toBe(false);
  });

  it('progress past the target does not unlock a second reward', () => {
    const s = withDaily([{ id: 'daily-harvest', progress: 8, claimed: true }]);
    const more = { ...s, quests: { ...s.quests, daily: { ...s.quests.daily, items: [{ id: 'daily-harvest', progress: 20, claimed: true }] } } };
    expect(claimDaily(more, 'daily-harvest').ok).toBe(false);
  });
});

describe('main and side quest claims validate completion too', () => {
  it('main quest: refused at 2/3, paid at 3/3, refused again', () => {
    const base = createNewGameState(T0);
    const partial = { ...base, quests: { ...base.quests, mainProgress: 2 } };
    expect(claimMain(partial, MAIN_QUESTS[0]!.id)).toEqual({ ok: false, message: 'Not finished yet.' });
    const done = { ...base, quests: { ...base.quests, mainProgress: 3 } };
    const r = claimMain(done, MAIN_QUESTS[0]!.id);
    if (!r.ok) throw new Error(r.message);
    expect(claimMain(r.state, MAIN_QUESTS[0]!.id).ok).toBe(false);
  });

  it('side quest: refused with 4 of 6 tomatoes, paid once with 6', () => {
    const bag = (n: number) => {
      const r = applyDeltas(createContainer(12), [{ itemId: 'tomato', delta: n }]);
      if (!r.ok) throw new Error(r.error);
      return r.container;
    };
    const accepted = acceptSide({ ...createNewGameState(T0), backpack: bag(4) }, 'side-ijah-tomato');
    if (!accepted.ok) throw new Error(accepted.message);
    expect(claimSide(accepted.state, 'side-ijah-tomato')).toEqual({ ok: false, message: 'Not finished yet.' });
    const ready = { ...accepted.state, backpack: bag(6) };
    const r = claimSide(ready, 'side-ijah-tomato');
    if (!r.ok) throw new Error(r.message);
    expect(claimSide(r.state, 'side-ijah-tomato').ok).toBe(false);
  });
});
