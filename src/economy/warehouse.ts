import { WAREHOUSE_LEVELS } from '../config/economy';
import { BACKPACK_LEVELS } from '../config/structures';
import { getItem, type ItemKind } from '../config/items';
import { applyDeltas, freeSpaceFor, summarize, withCapacity } from '../inventory/inventory';
import type { LedgerOp } from '../inventory/ledger';
import type { GameState } from '../game/state';
import { applyToState, ledgerMessage, type EconomyResult } from './ledgerState';
import { t } from '../i18n/i18n';

/** The barn (lumbung): the farm’s main storage. */

export type CarriedStorage = 'backpack' | 'warehouse';

export function moveItems(state: GameState, itemId: string, quantity: number, from: CarriedStorage, to: CarriedStorage): EconomyResult {
  if (from === to) return { ok: false, message: t('That amount isn’t valid.') };
  const r = applyToState(state, [
    { storage: from, itemId, delta: -quantity },
    { storage: to, itemId, delta: quantity },
  ]);
  if (!r.ok) return { ok: false, message: ledgerMessage(r.result.error, r.result.storage, r.result.itemId) };
  const name = getItem(itemId)?.name.toLowerCase() ?? itemId;
  return { ok: true, state: r.state, message: to === 'warehouse' ? t('Moved {quantity} {name} to the barn.', { quantity, name: t(name) }) : t('Moved {quantity} {name} to your backpack.', { quantity, name: t(name) }) };
}

/**
 * Stores every harvest and product from the backpack in the barn. Seeds and compost stay
 * in the backpack. Moves as much as fits, in one transaction.
 */
export function storeHarvest(state: GameState, kinds: readonly ItemKind[] = ['produce', 'product', 'material', 'fish']): EconomyResult {
  let target = state.warehouse.storage;
  const ops: LedgerOp[] = [];
  let moved = 0;
  for (const stack of summarize(state.backpack)) {
    const kind = getItem(stack.itemId)?.kind;
    if (!kind || !kinds.includes(kind)) continue;
    const fit = Math.min(stack.quantity, freeSpaceFor(target, stack.itemId));
    if (fit <= 0) continue;
    const r = applyDeltas(target, [{ itemId: stack.itemId, delta: fit }]);
    if (!r.ok) continue;
    target = r.container;
    ops.push({ storage: 'backpack', itemId: stack.itemId, delta: -fit }, { storage: 'warehouse', itemId: stack.itemId, delta: fit });
    moved += fit;
  }
  if (moved === 0) return { ok: false, message: ops.length === 0 && summarize(state.backpack).every((s) => !kinds.includes(getItem(s.itemId)?.kind ?? 'supply')) ? t('No harvest in your backpack to store.') : t('The barn is full.') };
  const r = applyToState(state, ops);
  if (!r.ok) return { ok: false, message: ledgerMessage(r.result.error, r.result.storage, r.result.itemId) };
  return { ok: true, state: r.state, message: t("Stored {moved} items in the barn.", { moved }) };
}

export function warehouseUpgradeCost(state: GameState): number | null {
  return WAREHOUSE_LEVELS[state.warehouse.level - 1]?.upgradeCost ?? null;
}

export function upgradeWarehouse(state: GameState): EconomyResult {
  const cost = warehouseUpgradeCost(state);
  const next = WAREHOUSE_LEVELS[state.warehouse.level];
  if (cost === null || !next) return { ok: false, message: t('The barn is already at its largest.') };
  const paid = applyToState(state, [], -cost);
  if (!paid.ok) return { ok: false, message: t("Upgrading costs {cost} coins.", { cost }) };
  return {
    ok: true,
    // Existing contents are carried over unchanged; only capacity grows.
    state: { ...paid.state, warehouse: { level: state.warehouse.level + 1, storage: withCapacity(paid.state.warehouse.storage, next.capacity) } },
    message: t("Barn upgraded: {capacity} slots.", { capacity: next.capacity }),
  };
}

export function backpackUpgradeCost(state: GameState): number | null {
  return BACKPACK_LEVELS[state.backpackLevel - 1]?.upgradeCost ?? null;
}

/** A bigger backpack; contents are kept. */
export function upgradeBackpack(state: GameState): EconomyResult {
  const cost = backpackUpgradeCost(state);
  const next = BACKPACK_LEVELS[state.backpackLevel];
  if (cost === null || !next) return { ok: false, message: t('Your backpack is already the biggest.') };
  const paid = applyToState(state, [], -cost);
  if (!paid.ok) return { ok: false, message: t("A bigger backpack costs {cost} coins.", { cost }) };
  return { ok: true, state: { ...paid.state, backpackLevel: state.backpackLevel + 1, backpack: withCapacity(paid.state.backpack, next.capacity) }, message: t("Backpack upgraded: {capacity} slots.", { capacity: next.capacity }) };
}
