import { describe, expect, it } from 'vitest';
import { getStructure } from '../../src/config/structures';
import { xpForLevel } from '../../src/config/progression';
import { createNewGameState, type GameState } from '../../src/game/state';
import { footprint, moveStructure, placeStructure, storeStructure, validatePlacement } from '../../src/structures/placement';
import { validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;
/** An open meadow in the lowland, clear of the farm, paths and plots. */
const OPEN = { gx: 24, gz: -10 };

function farm(level = 6, coins = 2000): GameState {
  return { ...createNewGameState(T0), coins, xp: xpForLevel(level), levelRewardsClaimed: level };
}

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  const v = validateGameState(r.state);
  if (!v.ok) throw new Error(v.errors.join('; '));
  return r.state;
}

describe('placement validation', () => {
  it('accepts open, flat, walkable ground', () => {
    expect(validatePlacement(farm(), 'chicken-coop', OPEN.gx, OPEN.gz, 0)).toEqual({ ok: true });
  });

  it('rotates footprints by quarter turns', () => {
    const def = getStructure('duck-pen')!;
    expect(footprint(def, 0, 0, 0)).toEqual({ minX: 0, maxX: 4, minZ: 0, maxZ: 3 });
    expect(footprint(def, 0, 0, 1)).toEqual({ minX: 0, maxX: 3, minZ: 0, maxZ: 4 });
  });

  it('rejects overlaps with the farm, plots, buildings, the pond and other structures', () => {
    const s = farm();
    expect(validatePlacement(s, 'torch', 2, 4, 0).ok).toBe(false); // inside the field
    expect(validatePlacement(s, 'torch', -13, -9, 0).ok).toBe(false); // the farmhouse
    expect(validatePlacement(s, 'torch', -11, 3, 0).ok).toBe(false); // the barn
    expect(validatePlacement(s, 'torch', 17, 15, 0).ok).toBe(false); // the pond
    expect(validatePlacement(s, 'chicken-coop', 18, -20, 0)).toEqual({ ok: false, reason: 'Something is already there.' }); // a forage patch
    const placed = ok(placeStructure(s, 'chicken-coop', OPEN.gx, OPEN.gz, 0));
    const r = validatePlacement(placed, 'torch', OPEN.gx + 1, OPEN.gz + 1, 0);
    expect(r).toEqual({ ok: false, reason: 'It overlaps the chicken coop.' });
    // Touching edges is fine.
    expect(validatePlacement(placed, 'torch', OPEN.gx + 3, OPEN.gz, 0).ok).toBe(true);
  });

  it('rejects the world edge, the roads to the regions and locked regions', () => {
    const s = farm();
    expect(validatePlacement(s, 'torch', 60, 60, 0).ok).toBe(false);
    expect(validatePlacement(s, 'torch', 0, -50, 0)).toEqual({ ok: false, reason: 'That would block the road.' });
    expect(validatePlacement(s, 'torch', 5, -108, 0)).toEqual({ ok: false, reason: 'That region isn’t open yet.' });
    expect(validatePlacement({ ...s, regions: ['tropical-lowland', 'highland-plantation'] }, 'torch', 12, -112, 0).ok).toBe(true);
  });

  it('rejects steep ground and extra runtime obstacles such as trees', () => {
    const s = farm();
    expect(validatePlacement(s, 'torch', OPEN.gx, OPEN.gz, 0, { extraCircles: [{ x: OPEN.gx + 0.5, z: OPEN.gz + 0.5, r: 0.5 }] }).ok).toBe(false);
    // Somewhere on the hillside at the lowland’s edge the ground is too steep to build on.
    const reasons: string[] = [];
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const gx = Math.round(Math.cos(a) * 46);
      const gz = Math.round(Math.sin(a) * 46);
      const r = validatePlacement(s, 'goat-shed', gx, gz, 0);
      if (!r.ok) reasons.push(r.reason);
    }
    expect(reasons).toContain('The ground is too steep here.');
  });

  it('rejects off-grid positions and unknown kinds', () => {
    expect(validatePlacement(farm(), 'torch', 18.5, -20, 0).ok).toBe(false);
    expect(validatePlacement(farm(), 'castle', 18, -20, 0).ok).toBe(false);
  });
});

describe('placing, moving and putting away', () => {
  it('charges once, then re-placing a stored structure is free', () => {
    const s = farm();
    const placed = ok(placeStructure(s, 'torch', OPEN.gx, OPEN.gz, 0));
    expect(placed.coins).toBe(s.coins - getStructure('torch')!.cost);
    const stored = ok(storeStructure(placed, placed.structures[0]!.id));
    expect(stored.storedStructures).toEqual({ torch: 1 });
    const again = ok(placeStructure(stored, 'torch', OPEN.gx + 4, OPEN.gz, 0));
    expect(again.coins).toBe(placed.coins);
    expect(again.storedStructures).toEqual({});
  });

  it('refuses invalid placements without charging', () => {
    const s = farm();
    const r = placeStructure(s, 'torch', 2, 4, 0);
    expect(r.ok).toBe(false);
    expect(s.structures).toEqual([]);
  });

  it('moves a structure only to a valid spot, ignoring its own footprint', () => {
    const s = ok(placeStructure(farm(), 'chicken-coop', OPEN.gx, OPEN.gz, 0));
    const id = s.structures[0]!.id;
    const nudged = ok(moveStructure(s, id, OPEN.gx + 1, OPEN.gz, 1));
    expect(nudged.structures[0]).toMatchObject({ gx: OPEN.gx + 1, rot: 1 });
    expect(moveStructure(s, id, 2, 4, 0).ok).toBe(false);
  });

  it('respects unlock levels and coins', () => {
    expect(placeStructure(farm(1), 'chicken-coop', OPEN.gx, OPEN.gz, 0)).toMatchObject({ ok: false });
    expect(placeStructure(farm(6, 10), 'chicken-coop', OPEN.gx, OPEN.gz, 0)).toMatchObject({ ok: false });
  });
});
