import { describe, expect, it } from 'vitest';
import { TREE_SPECIES } from '../../src/config/nature';
import { WOOD_ITEM_ID } from '../../src/config/items';
import { createNewGameState, type GameState } from '../../src/game/state';
import { countItem } from '../../src/inventory/inventory';
import { IMPACT_SECONDS, SWING_SECONDS, startHold, stepHold, type ChopHold } from '../../src/nature/chopHold';
import { chopTree, treeStatus } from '../../src/nature/trees';
import { validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;
const FRAME = 1 / 60;

/** Holds for `seconds` at 60 frames a second; counts swings and impacts. */
function hold(h: ChopHold, seconds: number, eligible = true): { h: ChopHold | null; swings: number; impacts: number } {
  let swings = 0;
  let impacts = 0;
  let cur: ChopHold | null = h;
  for (let t = 0; t < seconds && cur; t += FRAME) {
    const step = stepHold(cur, FRAME, true, eligible);
    if (step.swingStarted) swings++;
    if (step.impact) impacts++;
    cur = step.hold;
  }
  return { h: cur, swings, impacts };
}

describe('hold-to-chop timing', () => {
  it('a press that is released at once does nothing (no swing, no hit)', () => {
    const step = stepHold(startHold('woodlot-1'), FRAME, false, true);
    expect(step).toMatchObject({ hold: null, swingStarted: false, impact: false, stopped: 'released', interrupted: false });
  });

  it('holding swings again and again, one hit per swing at the impact moment', () => {
    const first = stepHold(startHold('woodlot-1'), FRAME, true, true);
    expect(first.swingStarted).toBe(true);
    expect(first.impact).toBe(false);
    // Just before the impact moment: nothing has landed yet.
    const early = hold(first.hold!, IMPACT_SECONDS - 3 * FRAME);
    expect(early.impacts).toBe(0);
    const r = hold(first.hold!, SWING_SECONDS * 3 + FRAME);
    expect(r.impacts).toBe(3);
    expect(r.h?.hits).toBe(3);
    expect(r.swings).toBeGreaterThanOrEqual(3);
  });

  it('releasing before the blade lands interrupts the swing without a hit', () => {
    const started = stepHold(startHold('woodlot-1'), FRAME, true, true).hold!;
    const mid = hold(started, IMPACT_SECONDS / 2).h!;
    const stop = stepHold(mid, FRAME, false, true);
    expect(stop).toMatchObject({ hold: null, impact: false, stopped: 'released', interrupted: true });
  });

  it('releasing after the hit landed keeps it and interrupts nothing', () => {
    const started = stepHold(startHold('woodlot-1'), FRAME, true, true).hold!;
    const landed = hold(started, IMPACT_SECONDS + 2 * FRAME);
    expect(landed.impacts).toBe(1);
    const stop = stepHold(landed.h!, FRAME, false, true);
    expect(stop).toMatchObject({ stopped: 'released', interrupted: false, impact: false });
  });

  it('stops as soon as chopping becomes impossible (moved away, panel opened, tree gone)', () => {
    const started = stepHold(startHold('woodlot-1'), FRAME, true, true).hold!;
    const stop = stepHold(started, FRAME, true, false);
    expect(stop).toMatchObject({ hold: null, stopped: 'ineligible', interrupted: true, impact: false });
  });

  it('a long frame can never land two hits', () => {
    let cur: ChopHold | null = stepHold(startHold('woodlot-1'), FRAME, true, true).hold;
    let impacts = 0;
    for (let i = 0; i < 4 && cur; i++) {
      const step = stepHold(cur, 5, true, true);
      if (step.impact) impacts++;
      cur = step.hold;
    }
    // Four 5-second frames: land, start next, land, start next.
    expect(impacts).toBe(2);
  });

  it('the timing matches the swing animation', () => {
    expect(IMPACT_SECONDS).toBeLessThan(SWING_SECONDS);
    expect(IMPACT_SECONDS).toBeGreaterThan(SWING_SECONDS * 0.5);
  });
});

describe('hold-to-chop with the tree logic', () => {
  /** Plays a hold against the real tree rules, as the game does: chopTree at each impact. */
  function play(s: GameState, id: string, seconds: number, now = T0): { s: GameState; impacts: number; felled: number } {
    let cur: ChopHold | null = startHold(id);
    let impacts = 0;
    let felled = 0;
    for (let t = 0; t < seconds && cur; t += FRAME) {
      const eligible = treeStatus(s, id, now).kind === 'standing';
      const step = stepHold(cur, FRAME, true, eligible);
      cur = step.hold;
      if (step.impact) {
        impacts++;
        const r = chopTree(s, id, now);
        if (!r.ok) throw new Error(r.message);
        s = r.state;
        if (r.felled) {
          felled++;
          cur = null;
        }
        const v = validateGameState(s);
        if (!v.ok) throw new Error(v.errors.join('; '));
      }
    }
    return { s, impacts, felled };
  }

  it('holding long enough fells a sengon exactly once, with its wood once', () => {
    const start = createNewGameState(T0);
    const r = play(start, 'woodlot-1', 30);
    expect(r.impacts).toBe(TREE_SPECIES.sengon.hits);
    expect(r.felled).toBe(1);
    expect(countItem(r.s.backpack, WOOD_ITEM_ID)).toBe(TREE_SPECIES.sengon.wood);
    expect(treeStatus(r.s, 'woodlot-1', T0).kind).toBe('stump');
  });

  it('progress is kept between holds and the next hold resumes from it', () => {
    const start = createNewGameState(T0);
    // Long enough for exactly one hit, then released.
    const first = play(start, 'woodlot-6', IMPACT_SECONDS + SWING_SECONDS * 0.5);
    expect(first.impacts).toBe(1);
    expect(treeStatus(first.s, 'woodlot-6', T0)).toEqual({ kind: 'standing', hits: 1, total: TREE_SPECIES.jati.hits });
    // A second hold continues from 1 and fells the teak on its last hit.
    const second = play(first.s, 'woodlot-6', 30);
    expect(second.impacts).toBe(TREE_SPECIES.jati.hits - 1);
    expect(second.felled).toBe(1);
    expect(countItem(second.s.backpack, WOOD_ITEM_ID)).toBe(TREE_SPECIES.jati.wood);
  });

  it('holding on a felled tree does nothing more', () => {
    const felled = play(createNewGameState(T0), 'woodlot-1', 30).s;
    const again = play(felled, 'woodlot-1', 5);
    expect(again.impacts).toBe(0);
    expect(again.felled).toBe(0);
    expect(countItem(again.s.backpack, WOOD_ITEM_ID)).toBe(TREE_SPECIES.sengon.wood);
  });
});
