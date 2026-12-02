import { describe, expect, it } from 'vitest';
import { TREE_SPECIES, getNatureTree } from '../../src/config/nature';
import { xpForLevel } from '../../src/config/progression';
import { storeHarvest } from '../../src/economy/warehouse';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer } from '../../src/inventory/inventory';
import { chopTree, treeObstacles, treeStatus } from '../../src/nature/trees';
import { placeStructure, validatePlacement } from '../../src/structures/placement';
import { validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;
const SENGON = TREE_SPECIES.sengon;
const JATI = TREE_SPECIES.jati;

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  const v = validateGameState(r.state);
  if (!v.ok) throw new Error(v.errors.join('; '));
  return r.state;
}

function chopTimes(s: GameState, id: string, n: number, now = T0): GameState {
  for (let i = 0; i < n; i++) s = ok(chopTree(s, id, now));
  return s;
}

/** A backpack with every slot taken by other things. */
const FULL = createContainer(12, Array.from({ length: 12 }, () => ({ itemId: 'corn', quantity: 50 })));

describe('tree cutting', () => {
  it('only designated harvestable trees can be cut; protected ones are refused untouched', () => {
    const s = createNewGameState(T0);
    expect(treeStatus(s, 'woodlot-1', T0)).toEqual({ kind: 'standing', hits: 0, total: SENGON.hits });
    const banyan = chopTree(s, 'village-banyan', T0);
    expect(banyan.ok).toBe(false);
    expect(banyan.ok === false && banyan.message).toContain('never cut');
    expect(chopTree(s, 'no-such-tree', T0).ok).toBe(false);
    expect(getNatureTree('village-banyan')?.category).toBe('protected');
  });

  it('progresses one chop at a time and fells the tree on the last one', () => {
    let s = createNewGameState(T0);
    s = chopTimes(s, 'woodlot-1', SENGON.hits - 1);
    expect(treeStatus(s, 'woodlot-1', T0)).toEqual({ kind: 'standing', hits: SENGON.hits - 1, total: SENGON.hits });
    expect(countItem(s.backpack, 'wood')).toBe(0);
    const felled = chopTree(s, 'woodlot-1', T0);
    if (!felled.ok) throw new Error(felled.message);
    expect(felled.felled).toBe(true);
    expect(countItem(felled.state.backpack, 'wood')).toBe(SENGON.wood);
    expect(treeStatus(felled.state, 'woodlot-1', T0)).toMatchObject({ kind: 'stump', logs: 0 });
  });

  it('gives each species its own wood', () => {
    const s = chopTimes(createNewGameState(T0), 'woodlot-6', JATI.hits);
    expect(countItem(s.backpack, 'wood')).toBe(JATI.wood);
  });

  it('never loses wood when the backpack is full: it waits at the stump', () => {
    const full = { ...createNewGameState(T0), backpack: FULL };
    const s = chopTimes(full, 'woodlot-6', JATI.hits);
    expect(countItem(s.backpack, 'wood')).toBe(0);
    expect(treeStatus(s, 'woodlot-6', T0)).toMatchObject({ kind: 'stump', logs: JATI.wood });
    // Still full: picking up is refused and nothing changes.
    expect(chopTree(s, 'woodlot-6', T0).ok).toBe(false);
    // Make room for some: only that much is taken, the rest stays.
    const r = applyDeltas(createContainer(12, Array.from({ length: 11 }, () => ({ itemId: 'corn', quantity: 50 }))), [{ itemId: 'wood', delta: 47 }]);
    if (!r.ok) throw new Error(r.error);
    const partial = ok(chopTree({ ...s, backpack: r.container }, 'woodlot-6', T0 + 1000));
    expect(countItem(partial.backpack, 'wood')).toBe(50);
    expect(treeStatus(partial, 'woodlot-6', T0 + 1000)).toMatchObject({ kind: 'stump', logs: JATI.wood - 3 });
  });

  it('a stump regrows only after its wood is collected and the time has passed', () => {
    const full = { ...createNewGameState(T0), backpack: FULL };
    const waiting = chopTimes(full, 'woodlot-1', SENGON.hits);
    expect(treeStatus(waiting, 'woodlot-1', T0 + SENGON.regrowMs * 3)).toMatchObject({ kind: 'stump', logs: SENGON.wood });
    const s = chopTimes(createNewGameState(T0), 'woodlot-1', SENGON.hits);
    expect(chopTree(s, 'woodlot-1', T0 + 1000)).toEqual({ ok: false, message: 'Only a stump is left. It will grow back.' });
    expect(treeStatus(s, 'woodlot-1', T0 + SENGON.regrowMs - 1)).toMatchObject({ kind: 'stump', regrowInMs: 1 });
    expect(treeStatus(s, 'woodlot-1', T0 + SENGON.regrowMs)).toEqual({ kind: 'standing', hits: 0, total: SENGON.hits });
    const again = chopTimes(s, 'woodlot-1', SENGON.hits, T0 + SENGON.regrowMs);
    expect(countItem(again.backpack, 'wood')).toBe(SENGON.wood * 2);
  });

  it('extra chops after felling never create more wood', () => {
    let s = chopTimes(createNewGameState(T0), 'woodlot-1', SENGON.hits);
    for (let i = 0; i < 10; i++) {
      const r = chopTree(s, 'woodlot-1', T0 + i);
      if (r.ok) s = r.state;
    }
    expect(countItem(s.backpack, 'wood')).toBe(SENGON.wood);
  });

  it('a tree under a building placed before v1.1 is absent and cannot be cut', () => {
    const tree = getNatureTree('woodlot-1')!;
    const s: GameState = { ...createNewGameState(T0), structures: [{ id: 'structure-1', kind: 'torch', gx: Math.floor(tree.x), gz: Math.floor(tree.z), rot: 0 }], structureSeq: 1 };
    expect(treeStatus(s, 'woodlot-1', T0)).toEqual({ kind: 'absent' });
    expect(chopTree(s, 'woodlot-1', T0).ok).toBe(false);
  });

  it('wood can be stored in the barn and sold', () => {
    const s = chopTimes(createNewGameState(T0), 'woodlot-1', SENGON.hits);
    const stored = ok(storeHarvest(s));
    expect(countItem(stored.warehouse.storage, 'wood')).toBe(SENGON.wood);
  });
});

describe('trees and building', () => {
  it('nothing can be built on a tree spot', () => {
    const s = { ...createNewGameState(T0), xp: xpForLevel(3), levelRewardsClaimed: 3 };
    const tree = getNatureTree('woodlot-1')!;
    const at = { gx: Math.floor(tree.x), gz: Math.floor(tree.z) };
    expect(validatePlacement(s, 'torch', at.gx, at.gz, 0, { extraCircles: treeObstacles(s) }).ok).toBe(false);
  });

  it('wooden structures take wood from the backpack or barn, together with coins, or nothing', () => {
    const base = { ...createNewGameState(T0), coins: 100 };
    expect(placeStructure(base, 'log-bench', 24, -10, 0)).toMatchObject({ ok: false, message: 'You need 4 wood (backpack or barn).' });
    const r = applyDeltas(createContainer(16), [{ itemId: 'wood', delta: 5 }]);
    if (!r.ok) throw new Error(r.error);
    const placed = ok(placeStructure({ ...base, warehouse: { level: 1, storage: r.container } }, 'log-bench', 24, -10, 0));
    expect(countItem(placed.warehouse.storage, 'wood')).toBe(1);
    expect(placed.coins).toBe(90);
  });
});

describe('tree state in saves', () => {
  it('accepts real tree states and rejects impossible ones', () => {
    const s = chopTimes(createNewGameState(T0), 'woodlot-1', 1);
    expect(validateGameState(s).ok).toBe(true);
    const bad = (trees: Record<string, unknown>): boolean => validateGameState({ ...s, nature: { trees: trees as never, weeds: {} } }).ok;
    expect(bad({ 'woodlot-1': { hits: SENGON.hits, felledAt: null, logs: 0 } })).toBe(false);
    expect(bad({ 'woodlot-1': { hits: SENGON.hits, felledAt: T0, logs: SENGON.wood + 1 } })).toBe(false);
    expect(bad({ 'village-banyan': { hits: 0, felledAt: null, logs: 0 } })).toBe(false);
    expect(bad({ 'made-up': { hits: 0, felledAt: null, logs: 0 } })).toBe(false);
    expect(bad({ 'woodlot-1': { hits: 1, felledAt: null, logs: 2 } })).toBe(false);
  });
});
