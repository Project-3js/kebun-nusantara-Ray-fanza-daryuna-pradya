import { CROPS } from '../config/crops';
import { PLAYER_LEVEL } from '../config/economy';
import { FERTILIZER_ITEM_ID, getItem } from '../config/items';
import { countAcross, planTake } from '../inventory/ledger';
import { summarize } from '../inventory/inventory';
import type { GameState } from '../game/state';
import { applyToState, ledgerMessage, ledgerOf, type EconomyResult } from './ledgerState';

/** Direct selling and the seed shop at the market stall. */

export interface SellableView {
  itemId: string;
  price: number;
  inBackpack: number;
  inWarehouse: number;
}

export function sellableItems(state: GameState): SellableView[] {
  const ids = new Set([...summarize(state.backpack), ...summarize(state.warehouse.storage)].map((s) => s.itemId));
  const ledger = ledgerOf(state);
  return [...ids]
    .map((itemId) => ({ itemId, price: getItem(itemId)?.sellPrice ?? 0, inBackpack: countAcross(ledger, itemId, ['backpack']), inWarehouse: countAcross(ledger, itemId, ['warehouse']) }))
    .filter((v) => v.price > 0);
}

/** What the shop sells: seeds of every crop the player may grow, plus compost. */
export function shopItems(): Array<{ itemId: string; price: number }> {
  const seeds = CROPS.filter((c) => c.plotType === 'field' && c.unlockLevel <= PLAYER_LEVEL).map((c) => c.seed.itemId);
  return [...seeds, FERTILIZER_ITEM_ID].map((itemId) => ({ itemId, price: getItem(itemId)?.buyPrice ?? 0 })).filter((v) => v.price > 0);
}

/** Sells from the backpack first, then the barn, and adds coins in the same transaction. */
export function sellItem(state: GameState, itemId: string, quantity: number): EconomyResult {
  const item = getItem(itemId);
  if (!item || item.sellPrice <= 0) return { ok: false, message: 'The market doesn’t buy that.' };
  if (!Number.isInteger(quantity) || quantity <= 0) return { ok: false, message: 'That amount isn’t valid.' };
  const ops = planTake(ledgerOf(state), itemId, quantity, ['backpack', 'warehouse']);
  if (!ops) return { ok: false, message: `You don’t have ${quantity} ${item.name.toLowerCase()}.` };
  const earned = item.sellPrice * quantity;
  const r = applyToState(state, ops, earned);
  if (!r.ok) return { ok: false, message: ledgerMessage(r.result.error, r.result.storage, r.result.itemId) };
  return { ok: true, state: { ...r.state, stats: { ...r.state.stats, sold: r.state.stats.sold + quantity } }, message: `Sold ${quantity} ${item.name.toLowerCase()} for ${earned} coins.` };
}

/** Buys into the backpack, or into the barn if the backpack has no room. */
export function buyItem(state: GameState, itemId: string, quantity: number): EconomyResult {
  const offer = shopItems().find((s) => s.itemId === itemId);
  const item = getItem(itemId);
  if (!offer || !item) return { ok: false, message: 'The shop doesn’t sell that.' };
  if (!Number.isInteger(quantity) || quantity <= 0) return { ok: false, message: 'That amount isn’t valid.' };
  const cost = offer.price * quantity;
  if (state.coins < cost) return { ok: false, message: `That costs ${cost} coins.` };
  for (const destination of ['backpack', 'warehouse'] as const) {
    const r = applyToState(state, [{ storage: destination, itemId, delta: quantity }], -cost);
    if (r.ok) return { ok: true, state: r.state, message: `Bought ${quantity} ${item.name.toLowerCase()}${destination === 'warehouse' ? ' (sent to the barn)' : ''}.` };
    if (r.result.error !== 'no-space') return { ok: false, message: ledgerMessage(r.result.error, r.result.storage, r.result.itemId) };
  }
  return { ok: false, message: 'There’s no room in your backpack or the barn.' };
}
