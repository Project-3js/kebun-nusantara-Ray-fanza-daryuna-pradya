import { getItem } from '../config/items';

/**
 * Pure, immutable inventory containers. Every change goes through `applyDeltas`, which
 * validates the whole change set first and either returns a brand-new container with all
 * changes applied or an error with the original container untouched. There is no code
 * path that applies half a transaction.
 */

export interface ItemStack {
  itemId: string;
  quantity: number;
}

export interface Container {
  /** Maximum number of stacks (slots). */
  capacity: number;
  stacks: ItemStack[];
}

export interface ItemDelta {
  itemId: string;
  /** Positive adds, negative removes. Must be a non-zero integer. */
  delta: number;
}

export type InventoryError = 'invalid-quantity' | 'unknown-item' | 'insufficient-items' | 'no-space';

export type InventoryResult = { ok: true; container: Container } | { ok: false; error: InventoryError; itemId?: string };

export function createContainer(capacity: number, stacks: ItemStack[] = []): Container {
  return { capacity, stacks: stacks.map((s) => ({ ...s })) };
}

export function countItem(container: Container, itemId: string): number {
  let total = 0;
  for (const s of container.stacks) if (s.itemId === itemId) total += s.quantity;
  return total;
}

export function usedSlots(container: Container): number {
  return container.stacks.length;
}

function stackSizeOf(itemId: string): number | null {
  return getItem(itemId)?.stackSize ?? null;
}

/** How many more of `itemId` fit, counting partial stacks and free slots. */
export function freeSpaceFor(container: Container, itemId: string): number {
  const size = stackSizeOf(itemId);
  if (size === null) return 0;
  let space = 0;
  for (const s of container.stacks) if (s.itemId === itemId) space += Math.max(0, size - s.quantity);
  space += Math.max(0, container.capacity - container.stacks.length) * size;
  return space;
}

/** Totals per item in insertion order, for display. */
export function summarize(container: Container): ItemStack[] {
  const totals = new Map<string, number>();
  for (const s of container.stacks) totals.set(s.itemId, (totals.get(s.itemId) ?? 0) + s.quantity);
  return [...totals].map(([itemId, quantity]) => ({ itemId, quantity }));
}

/**
 * Applies a set of item changes atomically. Removals are applied before additions so a
 * slot freed by spending the last seed can hold the harvest in the same transaction.
 */
export function applyDeltas(container: Container, deltas: readonly ItemDelta[]): InventoryResult {
  const net = new Map<string, number>();
  for (const d of deltas) {
    if (!Number.isInteger(d.delta) || d.delta === 0) return { ok: false, error: 'invalid-quantity', itemId: d.itemId };
    if (stackSizeOf(d.itemId) === null) return { ok: false, error: 'unknown-item', itemId: d.itemId };
    net.set(d.itemId, (net.get(d.itemId) ?? 0) + d.delta);
  }

  const stacks = container.stacks.map((s) => ({ ...s }));

  for (const [itemId, change] of net) {
    if (change >= 0) continue;
    let toRemove = -change;
    const available = stacks.reduce((sum, s) => (s.itemId === itemId ? sum + s.quantity : sum), 0);
    if (available < toRemove) return { ok: false, error: 'insufficient-items', itemId };
    for (let i = stacks.length - 1; i >= 0 && toRemove > 0; i--) {
      const s = stacks[i];
      if (!s || s.itemId !== itemId) continue;
      const take = Math.min(s.quantity, toRemove);
      s.quantity -= take;
      toRemove -= take;
      if (s.quantity === 0) stacks.splice(i, 1);
    }
  }

  for (const [itemId, change] of net) {
    if (change <= 0) continue;
    const size = stackSizeOf(itemId) ?? 0;
    let toAdd = change;
    for (const s of stacks) {
      if (toAdd === 0) break;
      if (s.itemId !== itemId || s.quantity >= size) continue;
      const put = Math.min(size - s.quantity, toAdd);
      s.quantity += put;
      toAdd -= put;
    }
    while (toAdd > 0) {
      if (stacks.length >= container.capacity) return { ok: false, error: 'no-space', itemId };
      const put = Math.min(size, toAdd);
      stacks.push({ itemId, quantity: put });
      toAdd -= put;
    }
  }

  return { ok: true, container: { capacity: container.capacity, stacks } };
}

export function addItems(container: Container, itemId: string, quantity: number): InventoryResult {
  return applyDeltas(container, [{ itemId, delta: quantity }]);
}

export function removeItems(container: Container, itemId: string, quantity: number): InventoryResult {
  return applyDeltas(container, [{ itemId, delta: -quantity }]);
}

/** Returns a list of integrity problems; an empty list means the container is valid. */
export function validateContainer(container: Container): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(container.capacity) || container.capacity <= 0) problems.push('capacity must be a positive integer');
  if (container.stacks.length > container.capacity) problems.push('more stacks than capacity');
  for (const s of container.stacks) {
    const size = stackSizeOf(s.itemId);
    if (size === null) problems.push(`unknown item ${s.itemId}`);
    if (!Number.isInteger(s.quantity) || s.quantity <= 0) problems.push(`invalid quantity for ${s.itemId}`);
    else if (size !== null && s.quantity > size) problems.push(`stack of ${s.itemId} exceeds stack size`);
  }
  return problems;
}
