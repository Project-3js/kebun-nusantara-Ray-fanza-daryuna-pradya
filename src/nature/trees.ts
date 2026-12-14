import { WOOD_ITEM_ID } from '../config/items';
import { NATURE_TREES, TREE_CLEARANCE, TREE_SPECIES, getNatureTree, type NatureTree } from '../config/nature';
import { getStructure } from '../config/structures';
import { applyToState } from '../economy/ledgerState';
import { freeSpaceFor } from '../inventory/inventory';
import type { GameState, TreeState } from '../game/state';
import { footprint } from '../structures/placement';
import { t } from '../i18n/i18n';

/**
 * Tree cutting (v1.1). Each harvestable tree takes a number of axe chops; the last one fells
 * it, giving wood. Wood that doesn’t fit in the backpack stays at the stump until collected,
 * so nothing is ever lost. Stumps grow back on a timer once their wood is collected.
 * Everything is derived from timestamps, so it behaves the same live, after a reload and
 * after time away.
 */

export type TreeStatus =
  | { kind: 'standing'; hits: number; total: number }
  | { kind: 'stump'; logs: number; regrowInMs: number }
  | { kind: 'protected'; note: string }
  /** Not present, because the player built something on this spot before v1.1. */
  | { kind: 'absent' };

const FRESH: TreeState = { hits: 0, felledAt: null, logs: 0 };

/** A tree is absent if a structure placed before v1.1 overlaps it. */
export function treeBlocked(state: GameState, tree: NatureTree): boolean {
  return state.structures.some((s) => {
    const def = getStructure(s.kind);
    if (!def) return false;
    const r = footprint(def, s.gx, s.gz, s.rot);
    const cx = Math.max(r.minX, Math.min(tree.x, r.maxX));
    const cz = Math.max(r.minZ, Math.min(tree.z, r.maxZ));
    return Math.hypot(tree.x - cx, tree.z - cz) < 1;
  });
}

/** The tree’s state with regrowth applied: a stump with no logs left grows back on time. */
export function effectiveTree(state: GameState, tree: NatureTree, now: number): TreeState {
  const t = state.nature.trees[tree.id] ?? FRESH;
  if (t.felledAt === null) return t;
  const species = TREE_SPECIES[tree.species];
  if (t.logs === 0 && now >= t.felledAt + species.regrowMs) return FRESH;
  return t;
}

export function treeStatus(state: GameState, id: string, now: number): TreeStatus {
  const tree = getNatureTree(id);
  if (!tree || treeBlocked(state, tree)) return { kind: 'absent' };
  if (tree.category === 'protected') return { kind: 'protected', note: tree.note ?? 'This tree is protected.' };
  const species = TREE_SPECIES[tree.species];
  const t = effectiveTree(state, tree, now);
  if (t.felledAt === null) return { kind: 'standing', hits: t.hits, total: species.hits };
  return { kind: 'stump', logs: t.logs, regrowInMs: t.logs > 0 ? 0 : Math.max(0, t.felledAt + species.regrowMs - now) };
}

export type ChopResult =
  | { ok: true; state: GameState; message: string; felled: boolean; wood: number }
  | { ok: false; message: string };

function withTree(state: GameState, id: string, t: TreeState): GameState {
  const trees = { ...state.nature.trees };
  if (t.hits === 0 && t.felledAt === null && t.logs === 0) delete trees[id];
  else trees[id] = t;
  return { ...state, nature: { ...state.nature, trees } };
}

/** Moves up to `logs` wood into the backpack; returns the new state and how much moved. */
function takeWood(state: GameState, logs: number): { state: GameState; moved: number } {
  const room = Math.min(logs, freeSpaceFor(state.backpack, WOOD_ITEM_ID));
  if (room <= 0) return { state, moved: 0 };
  const r = applyToState(state, [{ storage: 'backpack', itemId: WOOD_ITEM_ID, delta: room }]);
  return r.ok ? { state: r.state, moved: room } : { state, moved: 0 };
}

/**
 * One interaction with a tree: chop a standing tree, or collect wood left at a stump. The
 * reward handler checks everything itself; the interface is never trusted.
 */
export function chopTree(state: GameState, id: string, now: number): ChopResult {
  const tree = getNatureTree(id);
  if (!tree) return { ok: false, message: t('There is no tree there.') };
  const status = treeStatus(state, id, now);
  if (status.kind === 'absent') return { ok: false, message: t('There is no tree there.') };
  if (status.kind === 'protected') return { ok: false, message: status.note };
  const species = TREE_SPECIES[tree.species];
  const current = effectiveTree(state, tree, now);

  if (status.kind === 'stump') {
    if (status.logs === 0) return { ok: false, message: t('Only a stump is left. It will grow back.') };
    const taken = takeWood(state, status.logs);
    if (taken.moved === 0) return { ok: false, message: t('Your backpack is full. The wood is safe here until you make room.') };
    const left = status.logs - taken.moved;
    const next = withTree(taken.state, id, { ...current, logs: left });
    return { ok: true, state: next, felled: false, wood: taken.moved, message: left > 0 ? t('Picked up {n} wood. {left} more waiting here.', { n: taken.moved, left }) : t('Picked up {n} wood.', { n: taken.moved }) };
  }

  const hits = current.hits + 1;
  if (hits < species.hits) {
    return { ok: true, state: withTree(state, id, { hits, felledAt: null, logs: 0 }), felled: false, wood: 0, message: t("Chop! {hits} more to fell the {name}.", { hits: species.hits - hits, name: t(species.name).toLowerCase() }) };
  }
  // Felled: wood into the backpack, the rest stays at the stump.
  const felled = withTree(state, id, { hits: species.hits, felledAt: now, logs: species.wood });
  const taken = takeWood(felled, species.wood);
  const left = species.wood - taken.moved;
  const next = withTree(taken.state, id, { hits: species.hits, felledAt: now, logs: left });
  const message =
    left === 0
      ? t('Timber! You got {n} wood.', { n: species.wood })
      : taken.moved > 0
        ? t('Timber! {n} wood in your backpack; {left} left by the stump.', { n: taken.moved, left })
        : t('Timber! Your backpack is full, so the {n} wood is waiting by the stump.', { n: species.wood });
  return { ok: true, state: next, felled: true, wood: taken.moved, message };
}

/** Round obstacles for placement: every tree spot, standing or not, stays clear. */
export function treeObstacles(state: GameState): Array<{ x: number; z: number; r: number }> {
  return NATURE_TREES.filter((t) => !treeBlocked(state, t)).map((t) => ({ x: t.x, z: t.z, r: TREE_CLEARANCE }));
}
