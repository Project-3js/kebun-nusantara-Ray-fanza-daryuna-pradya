import { ORDERS, REQUESTERS } from '../config/economy';
import { getItem } from '../config/items';
import { RECIPES } from '../config/production';
import { createRng } from '../core/rng';
import { countAcross, planTake, type LedgerOp } from '../inventory/ledger';
import type { GameState, Order } from '../game/state';
import { applyToState, ledgerMessage, ledgerOf, type EconomyResult } from './ledgerState';
import { shopCrops } from './market';
import { t } from '../i18n/i18n';

/**
 * Order board. Orders only ever ask for things the player can actually make right now:
 * crops they can grow, and products of buildings they already own whose ingredients
 * they can grow. Generation is deterministic from the order counter.
 */

/** Crops the player can grow now. Rare varieties are never requested. */
export function growableCrops(state: GameState): string[] {
  return shopCrops(state).map((c) => c.id);
}

export function orderableItems(state: GameState): string[] {
  const crops = growableCrops(state);
  const owned = new Set(state.buildings.filter((b) => b.owned).map((b) => b.id));
  const products = RECIPES.filter((r) => owned.has(r.buildingId) && r.inputs.every((i) => crops.includes(i.itemId))).map((r) => r.output.itemId);
  return [...crops, ...new Set(products)];
}

export function generateOrder(seq: number, pool: readonly string[], now: number): Order {
  const rng = createRng(seq * 7919 + 104729);
  const available = [...pool];
  const kinds = Math.min(available.length, 1 + Math.floor(rng() * (available.length > 3 ? 3 : 2)));
  const items: Order['items'] = [];
  for (let i = 0; i < kinds; i++) {
    const index = Math.floor(rng() * available.length);
    const itemId = available.splice(index, 1)[0]!;
    const isProduct = getItem(itemId)?.kind === 'product';
    const quantity = isProduct ? 1 + Math.floor(rng() * 2) : 2 + Math.floor(rng() * 5);
    items.push({ itemId, quantity });
  }
  const value = items.reduce((sum, it) => sum + (getItem(it.itemId)?.sellPrice ?? 0) * it.quantity, 0);
  return {
    id: `order-${seq}`,
    requester: REQUESTERS[Math.floor(rng() * REQUESTERS.length)]!,
    items,
    reward: Math.round(value * ORDERS.rewardMultiplier) + ORDERS.rewardBonus,
    createdAt: now,
  };
}

/** Fills empty slots whose refill time has passed. Works the same after time offline. */
export function refreshOrders(state: GameState, now: number): GameState {
  const due = state.orders.refillAt.filter((t) => t <= now).sort((a, b) => a - b);
  if (due.length === 0) return state;
  const pool = orderableItems(state);
  let seq = state.orders.seq;
  const active = [...state.orders.active];
  const pending = state.orders.refillAt.filter((t) => t > now);
  for (const t of due) {
    if (active.length >= ORDERS.slots) break;
    seq += 1;
    active.push(generateOrder(seq, pool, t));
  }
  return { ...state, orders: { active, refillAt: pending, seq } };
}

export function orderProgress(state: GameState, order: Order): Array<{ itemId: string; need: number; have: number }> {
  const ledger = ledgerOf(state);
  return order.items.map((it) => ({ itemId: it.itemId, need: it.quantity, have: countAcross(ledger, it.itemId, ['backpack', 'warehouse']) }));
}

/** Delivers from the backpack first, then the barn, and pays the reward, all at once. */
export function deliverOrder(state: GameState, orderId: string, now: number): EconomyResult {
  const order = state.orders.active.find((o) => o.id === orderId);
  if (!order) return { ok: false, message: t('That order is no longer on the board.') };
  const ledger = ledgerOf(state);
  const ops: LedgerOp[] = [];
  for (const it of order.items) {
    const take = planTake(ledger, it.itemId, it.quantity, ['backpack', 'warehouse']);
    if (!take) return { ok: false, message: t('You need {quantity} {name}.', { quantity: it.quantity, name: t(getItem(it.itemId)?.name ?? it.itemId).toLowerCase() }) };
    ops.push(...take);
  }
  const paid = applyToState(state, ops, order.reward);
  if (!paid.ok) return { ok: false, message: ledgerMessage(paid.result.error, paid.result.storage, paid.result.itemId) };
  const next: GameState = {
    ...paid.state,
    orders: { ...paid.state.orders, active: paid.state.orders.active.filter((o) => o.id !== orderId), refillAt: [...paid.state.orders.refillAt, now + ORDERS.refillAfterDeliveryMs] },
    stats: { ...paid.state.stats, ordersDelivered: paid.state.stats.ordersDelivered + 1 },
  };
  return { ok: true, state: next, message: t("{requester} paid {reward} coins. Terima kasih!", { requester: order.requester, reward: order.reward }) };
}

/** Sets an order aside. There is no penalty; a new one arrives a little later. */
export function discardOrder(state: GameState, orderId: string, now: number): EconomyResult {
  if (!state.orders.active.some((o) => o.id === orderId)) return { ok: false, message: t('That order is no longer on the board.') };
  return {
    ok: true,
    state: { ...state, orders: { ...state.orders, active: state.orders.active.filter((o) => o.id !== orderId), refillAt: [...state.orders.refillAt, now + ORDERS.refillAfterDiscardMs] } },
    message: t('Order set aside. A new one will be posted soon.'),
  };
}
