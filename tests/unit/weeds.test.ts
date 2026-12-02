import { describe, expect, it } from 'vitest';
import { WEED_PATCHES, WEED_SPECIES, getWeedPatch } from '../../src/config/nature';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer } from '../../src/inventory/inventory';
import { clearWeed, weedObstacles, weedStatus } from '../../src/nature/weeds';
import { placeStructure, validatePlacement } from '../../src/structures/placement';
import { validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;
const ALANG = WEED_SPECIES['alang-alang'];
const SEMAK = WEED_SPECIES.semak;
const FULL = createContainer(12, Array.from({ length: 12 }, () => ({ itemId: 'corn', quantity: 50 })));

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  const v = validateGameState(r.state);
  if (!v.ok) throw new Error(v.errors.join('; '));
  return r.state;
}

describe('weed clearing', () => {
  it('clears an eligible patch in one go and gives its materials', () => {
    const s = ok(clearWeed(createNewGameState(T0), 'meadow-1', T0));
    expect(countItem(s.backpack, 'fiber')).toBe(2);
    expect(weedStatus(s, 'meadow-1', T0)).toMatchObject({ kind: 'cleared' });
    const scrub = ok(clearWeed(createNewGameState(T0), 'meadow-3', T0));
    expect(countItem(scrub.backpack, 'fiber')).toBe(1);
    expect(countItem(scrub.backpack, 'fertilizer')).toBe(createNewGameState(T0).backpack.stacks.find((x) => x.itemId === 'fertilizer')!.quantity + 1);
  });

  it('refuses anything that is not a clearable patch, and decorative grass is not one', () => {
    const s = createNewGameState(T0);
    expect(clearWeed(s, 'woodlot-1', T0).ok).toBe(false);
    expect(clearWeed(s, 'lawn-grass', T0).ok).toBe(false);
    expect(WEED_PATCHES.every((w) => w.species in WEED_SPECIES)).toBe(true);
  });

  it('never gives twice: a cleared patch is refused, also on rapid repeats', () => {
    let s = createNewGameState(T0);
    let successes = 0;
    for (let i = 0; i < 10; i++) {
      const r = clearWeed(s, 'meadow-2', T0 + i);
      if (r.ok) {
        successes += 1;
        s = r.state;
      }
    }
    expect(successes).toBe(1);
    expect(countItem(s.backpack, 'fiber')).toBe(2);
  });

  it('checks storage: a full backpack refuses clearing and changes nothing', () => {
    const s = { ...createNewGameState(T0), backpack: FULL };
    expect(clearWeed(s, 'meadow-1', T0)).toEqual({ ok: false, message: 'Your backpack is full. Make room before clearing.' });
    // All rewards or none: room for fiber but not compost still refuses the scrub.
    const r = applyDeltas(createContainer(12, Array.from({ length: 11 }, () => ({ itemId: 'corn', quantity: 50 }))), [{ itemId: 'fertilizer', delta: 30 }]);
    if (!r.ok) throw new Error(r.error);
    const almost = { ...createNewGameState(T0), backpack: r.container };
    expect(clearWeed(almost, 'meadow-3', T0).ok).toBe(false);
  });

  it('stays cleared until its regrowth time, then grows back', () => {
    const s = ok(clearWeed(createNewGameState(T0), 'meadow-1', T0));
    expect(weedStatus(s, 'meadow-1', T0 + ALANG.regrowMs - 1)).toEqual({ kind: 'cleared', regrowInMs: 1 });
    expect(weedStatus(s, 'meadow-1', T0 + ALANG.regrowMs)).toEqual({ kind: 'grown' });
    expect(SEMAK.regrowMs).toBeGreaterThan(0);
  });

  it('blocks building while standing; clearing frees the ground (other rules still apply)', () => {
    const s = createNewGameState(T0);
    const patch = getWeedPatch('east-2')!;
    const gx = Math.floor(patch.x);
    const gz = Math.floor(patch.z);
    expect(validatePlacement(s, 'torch', gx, gz, 0, { extraCircles: weedObstacles(s, T0) }).ok).toBe(false);
    const cleared = ok(clearWeed(s, 'east-2', T0));
    expect(validatePlacement(cleared, 'torch', gx, gz, 0, { extraCircles: weedObstacles(cleared, T0) }).ok).toBe(true);
  });

  it('fiber builds a scarecrow together with wood, all at once', () => {
    const r = applyDeltas(createContainer(12), [{ itemId: 'fiber', delta: 3 }, { itemId: 'wood', delta: 1 }]);
    if (!r.ok) throw new Error(r.error);
    const s = { ...createNewGameState(T0), backpack: r.container };
    const placed = ok(placeStructure(s, 'scarecrow', 24, -10, 0));
    expect(countItem(placed.backpack, 'fiber')).toBe(0);
    expect(countItem(placed.backpack, 'wood')).toBe(0);
    const fiberOnly = applyDeltas(createContainer(12), [{ itemId: 'fiber', delta: 3 }]);
    if (!fiberOnly.ok) throw new Error(fiberOnly.error);
    expect(placeStructure({ ...createNewGameState(T0), backpack: fiberOnly.container }, 'scarecrow', 24, -10, 0).ok).toBe(false);
  });

  it('validates weed records in saves', () => {
    const s = ok(clearWeed(createNewGameState(T0), 'meadow-1', T0));
    expect(validateGameState({ ...s, nature: { ...s.nature, weeds: { 'made-up': { clearedAt: T0 } } } }).ok).toBe(false);
    expect(validateGameState({ ...s, nature: { ...s.nature, weeds: { 'meadow-1': { clearedAt: -5 } } } }).ok).toBe(false);
  });
});
