import { WEED_CLEARANCE, WEED_PATCHES, WEED_SPECIES, getWeedPatch, type WeedPatch } from '../config/nature';
import { getItem } from '../config/items';
import { getStructure } from '../config/structures';
import { applyToState } from '../economy/ledgerState';
import type { GameState } from '../game/state';
import { footprint } from '../structures/placement';
import { t } from '../i18n/i18n';

/**
 * Weed clearing (v1.1). One sickle swing clears a patch and gives its materials, all at
 * once, or nothing if they don’t fit. Cleared ground stays cleared (also after a reload)
 * until the patch grows back on a timer. Derived from timestamps like everything else.
 */

export type WeedStatus = { kind: 'grown' } | { kind: 'cleared'; regrowInMs: number } | { kind: 'absent' };

/** A patch is absent if something built before v1.1 stands on it. */
export function weedBlocked(state: GameState, patch: WeedPatch): boolean {
  return state.structures.some((s) => {
    const def = getStructure(s.kind);
    if (!def) return false;
    const r = footprint(def, s.gx, s.gz, s.rot);
    const cx = Math.max(r.minX, Math.min(patch.x, r.maxX));
    const cz = Math.max(r.minZ, Math.min(patch.z, r.maxZ));
    return Math.hypot(patch.x - cx, patch.z - cz) < WEED_CLEARANCE;
  });
}

export function weedStatus(state: GameState, id: string, now: number): WeedStatus {
  const patch = getWeedPatch(id);
  if (!patch || weedBlocked(state, patch)) return { kind: 'absent' };
  const cleared = state.nature.weeds[id];
  if (!cleared) return { kind: 'grown' };
  const back = cleared.clearedAt + WEED_SPECIES[patch.species].regrowMs;
  return now >= back ? { kind: 'grown' } : { kind: 'cleared', regrowInMs: back - now };
}

export type ClearResult = { ok: true; state: GameState; message: string } | { ok: false; message: string };

export function clearWeed(state: GameState, id: string, now: number): ClearResult {
  const patch = getWeedPatch(id);
  if (!patch) return { ok: false, message: t('There is nothing to clear there.') };
  const status = weedStatus(state, id, now);
  if (status.kind !== 'grown') return { ok: false, message: t('This ground is already clear.') };
  const species = WEED_SPECIES[patch.species];
  const paid = applyToState(
    state,
    species.rewards.map((r) => ({ storage: 'backpack' as const, itemId: r.itemId, delta: r.quantity })),
  );
  if (!paid.ok) return { ok: false, message: t('Your backpack is full. Make room before clearing.') };
  const next: GameState = { ...paid.state, nature: { ...paid.state.nature, weeds: { ...paid.state.nature.weeds, [id]: { clearedAt: now } } } };
  const got = species.rewards.map((r) => `${r.quantity} ${getItem(r.itemId)?.name.toLowerCase() ?? r.itemId}`).join(' and ');
  return { ok: true, state: next, message: t("Cleared the {localName}. You got {got}.", { localName: t(species.localName).toLowerCase(), got }) };
}

/** Standing patches block building; cleared ground is free to build on. */
export function weedObstacles(state: GameState, now: number): Array<{ x: number; z: number; r: number }> {
  return WEED_PATCHES.filter((w) => weedStatus(state, w.id, now).kind === 'grown').map((w) => ({ x: w.x, z: w.z, r: WEED_CLEARANCE }));
}
