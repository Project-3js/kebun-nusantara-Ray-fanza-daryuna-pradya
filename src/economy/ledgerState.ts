import { getItem } from '../config/items';
import { applyLedger, type Ledger, type LedgerError, type LedgerOp, type LedgerResult, type StorageId } from '../inventory/ledger';
import type { GameState } from '../game/state';
import { mark, t } from '../i18n/i18n';

/** Result of every economy action: a whole new state, or a message and no change. */
export type EconomyResult = { ok: true; state: GameState; message: string } | { ok: false; message: string };

export const buildingStorage = (id: string): StorageId => `building:${id}`;

export function ledgerOf(state: GameState): Ledger {
  const storages: Ledger['storages'] = { backpack: state.backpack, warehouse: state.warehouse.storage };
  for (const b of state.buildings) storages[buildingStorage(b.id)] = b.storage;
  return { coins: state.coins, storages };
}

/** Writes every container and the coin balance from a ledger back into a new state. */
export function withLedger(state: GameState, ledger: Ledger): GameState {
  return {
    ...state,
    coins: ledger.coins,
    backpack: ledger.storages.backpack ?? state.backpack,
    warehouse: { ...state.warehouse, storage: ledger.storages.warehouse ?? state.warehouse.storage },
    buildings: state.buildings.map((b) => ({ ...b, storage: ledger.storages[buildingStorage(b.id)] ?? b.storage })),
  };
}

/** Applies a ledger transaction to the whole game state atomically. */
export function applyToState(state: GameState, ops: readonly LedgerOp[], coinDelta = 0): { ok: true; state: GameState } | { ok: false; result: Extract<LedgerResult, { ok: false }> } {
  const r = applyLedger(ledgerOf(state), ops, coinDelta);
  if (!r.ok) return { ok: false, result: r };
  return { ok: true, state: withLedger(state, r.ledger) };
}

const STORAGE_NAMES: Record<string, string> = { backpack: mark('your backpack'), warehouse: mark('the barn') };

export function storageName(id: StorageId | undefined): string {
  if (!id) return t('storage');
  return t(STORAGE_NAMES[id] ?? mark('the building’s storage'));
}

export function ledgerMessage(error: LedgerError, storage?: StorageId, itemId?: string): string {
  const item = itemId ? t(getItem(itemId)?.name ?? itemId).toLowerCase() : t('items');
  switch (error) {
    case 'insufficient-coins':
      return t('Not enough coins.');
    case 'no-space':
      return t('There’s no room in {storage}.', { storage: storageName(storage) });
    case 'insufficient-items':
      return t('You don’t have enough {item}.', { item });
    case 'invalid-quantity':
    case 'invalid-coins':
      return t('That amount isn’t valid.');
    case 'unknown-item':
    case 'unknown-storage':
      return t('That can’t be done.');
  }
}
