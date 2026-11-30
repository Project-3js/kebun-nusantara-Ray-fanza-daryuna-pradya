import { applyDeltas, countItem, type Container, type InventoryError } from './inventory';

/**
 * Atomic transactions across several containers and the coin balance.
 *
 * A transaction lists item changes per storage plus a coin change. Every part is
 * validated against a copy; only if all parts succeed is a new ledger returned. A
 * failure returns an error and the original ledger is untouched, so a transfer can
 * never remove items from one place without adding them to the other.
 */

export type StorageId = 'backpack' | 'warehouse' | `building:${string}`;

export interface Ledger {
  coins: number;
  storages: Partial<Record<StorageId, Container>>;
}

export interface LedgerOp {
  storage: StorageId;
  itemId: string;
  delta: number;
}

export type LedgerError = InventoryError | 'unknown-storage' | 'insufficient-coins' | 'invalid-coins';

export type LedgerResult = { ok: true; ledger: Ledger } | { ok: false; error: LedgerError; storage?: StorageId; itemId?: string };

export function applyLedger(ledger: Ledger, ops: readonly LedgerOp[], coinDelta = 0): LedgerResult {
  if (!Number.isInteger(coinDelta)) return { ok: false, error: 'invalid-coins' };
  const coins = ledger.coins + coinDelta;
  if (coins < 0) return { ok: false, error: 'insufficient-coins' };

  const byStorage = new Map<StorageId, LedgerOp[]>();
  for (const op of ops) {
    const list = byStorage.get(op.storage) ?? [];
    list.push(op);
    byStorage.set(op.storage, list);
  }
  const storages: Partial<Record<StorageId, Container>> = { ...ledger.storages };
  for (const [storage, list] of byStorage) {
    const container = ledger.storages[storage];
    if (!container) return { ok: false, error: 'unknown-storage', storage };
    const r = applyDeltas(container, list.map((o) => ({ itemId: o.itemId, delta: o.delta })));
    if (!r.ok) return { ok: false, error: r.error, storage, ...(r.itemId ? { itemId: r.itemId } : {}) };
    storages[storage] = r.container;
  }
  return { ok: true, ledger: { coins, storages } };
}

/** Total of an item across the given storages. */
export function countAcross(ledger: Ledger, itemId: string, from: readonly StorageId[]): number {
  return from.reduce((n, s) => n + (ledger.storages[s] ? countItem(ledger.storages[s]!, itemId) : 0), 0);
}

/**
 * Plans removal of `quantity` of an item, taking from storages in the given order.
 * Returns the ops, or null if there isn’t enough in total.
 */
export function planTake(ledger: Ledger, itemId: string, quantity: number, from: readonly StorageId[]): LedgerOp[] | null {
  if (!Number.isInteger(quantity) || quantity <= 0) return null;
  let remaining = quantity;
  const ops: LedgerOp[] = [];
  for (const storage of from) {
    const container = ledger.storages[storage];
    if (!container || remaining === 0) continue;
    const take = Math.min(countItem(container, itemId), remaining);
    if (take > 0) {
      ops.push({ storage, itemId, delta: -take });
      remaining -= take;
    }
  }
  return remaining === 0 ? ops : null;
}

export function transfer(ledger: Ledger, itemId: string, quantity: number, from: StorageId, to: StorageId): LedgerResult {
  if (from === to) return { ok: false, error: 'invalid-quantity' };
  return applyLedger(ledger, [
    { storage: from, itemId, delta: -quantity },
    { storage: to, itemId, delta: quantity },
  ]);
}
