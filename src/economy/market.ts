import { CROPS } from '../config/crops';
import { FERTILIZER_ITEM_ID, getItem } from '../config/items';
import { countAcross, planTake, type StorageId } from '../inventory/ledger';
import { playerLevel } from '../progression/progression';
import { summarize } from '../inventory/inventory';
import type { GameState } from '../game/state';
import { applyToState, ledgerMessage, ledgerOf, type EconomyResult } from './ledgerState';
import { t } from '../i18n/i18n';
import { dayPrice, marketPrice, type DayPrice } from './prices';
import { middlemanPrice } from './buyers';

/** Direct selling and the seed shop at the market stall. */

export interface SellableView extends DayPrice {
  inBackpack: number;
  inWarehouse: number;
}

/** Everything the player could sell, at today's prices (v1.4). */
export function sellableItems(state: GameState, now: number): SellableView[] {
  const ids = new Set([...summarize(state.backpack), ...summarize(state.warehouse.storage)].map((s) => s.itemId));
  const ledger = ledgerOf(state);
  return [...ids]
    .map((itemId) => ({ ...dayPrice(itemId, now), inBackpack: countAcross(ledger, itemId, ['backpack']), inWarehouse: countAcross(ledger, itemId, ['warehouse']) }))
    .filter((v) => v.price > 0);
}

/** Crops a player can buy and grow: unlocked by level, in an open region, and not rare. */
export function shopCrops(state: GameState) {
  const level = playerLevel(state);
  return CROPS.filter((c) => !c.rare && c.unlockLevel <= level && c.regions.some((r) => state.regions.includes(r)));
}

/** What the shop sells: seeds and saplings of every crop the player may grow, plus compost. */
export function shopItems(state: GameState): Array<{ itemId: string; price: number }> {
  const seeds = shopCrops(state).map((c) => c.seed.itemId);
  return [...seeds, FERTILIZER_ITEM_ID].map((itemId) => ({ itemId, price: getItem(itemId)?.buyPrice ?? 0 })).filter((v) => v.price > 0);
}

/**
 * Sells from the backpack first, then the barn, at the price of the day of `now`, and adds
 * coins in the same transaction.
 */
export function sellItem(state: GameState, itemId: string, quantity: number, now: number, from: readonly StorageId[] = ['backpack', 'warehouse']): EconomyResult {
  const item = getItem(itemId);
  if (!item || item.sellPrice <= 0) return { ok: false, message: t('The market doesn’t buy that.') };
  if (!Number.isInteger(quantity) || quantity <= 0) return { ok: false, message: t('That amount isn’t valid.') };
  const ops = planTake(ledgerOf(state), itemId, quantity, from);
  if (!ops) return { ok: false, message: t("You don’t have {quantity} {name}.", { quantity, name: t(item.name).toLowerCase() }) };
  const earned = marketPrice(itemId, now) * quantity;
  const r = applyToState(state, ops, earned);
  if (!r.ok) return { ok: false, message: ledgerMessage(r.result.error, r.result.storage, r.result.itemId) };
  return { ok: true, state: { ...r.state, stats: { ...r.state.stats, sold: r.state.stats.sold + quantity } }, message: t("Sold {quantity} {name} for {earned} coins.", { quantity, name: t(item.name).toLowerCase(), earned }) };
}

/**
 * Sells to a buyer at the stall (v1.12): the agreed price for each piece plus any tip, taken from
 * the backpack first, then the barn, in one transaction.
 */
export function sellToBuyer(state: GameState, itemId: string, quantity: number, unitPrice: number, tip: number, buyerName: string, from: readonly StorageId[] = ['backpack', 'warehouse'], bonus = 0): EconomyResult {
  const item = getItem(itemId);
  if (!item || item.sellPrice <= 0) return { ok: false, message: t('The market doesn’t buy that.') };
  if (!Number.isInteger(quantity) || quantity <= 0 || !Number.isInteger(unitPrice) || unitPrice <= 0 || !Number.isInteger(tip) || tip < 0 || !Number.isInteger(bonus) || bonus < 0) return { ok: false, message: t('That amount isn’t valid.') };
  const ops = planTake(ledgerOf(state), itemId, quantity, from);
  if (!ops) return { ok: false, message: t("You don’t have {quantity} {name}.", { quantity, name: t(item.name).toLowerCase() }) };
  const earned = unitPrice * quantity + tip + bonus;
  const r = applyToState(state, ops, earned);
  if (!r.ok) return { ok: false, message: ledgerMessage(r.result.error, r.result.storage, r.result.itemId) };
  const name = t(item.name).toLowerCase();
  // v1.13: a bulk buyer's bonus for the whole lot.
  const message =
    bonus > 0
      ? t('{buyer} bought {quantity} {name} in bulk: {earned} coins, with a {bonus}-coin bonus.', { buyer: buyerName, quantity, name, earned, bonus })
      : tip > 0
        ? t('{buyer} bought {quantity} {name}: {earned} coins, with a {tip}-coin tip.', { buyer: buyerName, quantity, name, earned, tip })
        : t('{buyer} bought {quantity} {name}: {earned} coins.', { buyer: buyerName, quantity, name, earned });
  return { ok: true, state: { ...r.state, stats: { ...r.state.stats, sold: r.state.stats.sold + quantity } }, message };
}

/** Sells everything of a kind to the tengkulak (v1.12) at his price, below the day's. */
export function sellToMiddleman(state: GameState, itemId: string, quantity: number, now: number, from: readonly StorageId[] = ['backpack', 'warehouse']): EconomyResult {
  const item = getItem(itemId);
  const unit = middlemanPrice(marketPrice(itemId, now));
  if (!item || unit <= 0) return { ok: false, message: t('The tengkulak doesn’t buy that.') };
  if (!Number.isInteger(quantity) || quantity <= 0) return { ok: false, message: t('That amount isn’t valid.') };
  const ops = planTake(ledgerOf(state), itemId, quantity, from);
  if (!ops) return { ok: false, message: t("You don’t have {quantity} {name}.", { quantity, name: t(item.name).toLowerCase() }) };
  const earned = unit * quantity;
  const r = applyToState(state, ops, earned);
  if (!r.ok) return { ok: false, message: ledgerMessage(r.result.error, r.result.storage, r.result.itemId) };
  return { ok: true, state: { ...r.state, stats: { ...r.state.stats, sold: r.state.stats.sold + quantity } }, message: t('The tengkulak took {quantity} {name} for {earned} coins.', { quantity, name: t(item.name).toLowerCase(), earned }) };
}

/** Buys into the backpack, or into the barn if the backpack has no room. */
export function buyItem(state: GameState, itemId: string, quantity: number): EconomyResult {
  const offer = shopItems(state).find((s) => s.itemId === itemId);
  const item = getItem(itemId);
  if (!offer || !item) return { ok: false, message: t('The shop doesn’t sell that.') };
  if (!Number.isInteger(quantity) || quantity <= 0) return { ok: false, message: t('That amount isn’t valid.') };
  const cost = offer.price * quantity;
  if (state.coins < cost) return { ok: false, message: t("That costs {cost} coins.", { cost }) };
  for (const destination of ['backpack', 'warehouse'] as const) {
    const r = applyToState(state, [{ storage: destination, itemId, delta: quantity }], -cost);
    if (r.ok) return { ok: true, state: r.state, message: destination === 'warehouse' ? t('Bought {quantity} {name} (sent to the barn).', { quantity, name: t(item.name).toLowerCase() }) : t('Bought {quantity} {name}.', { quantity, name: t(item.name).toLowerCase() }) };
    if (r.result.error !== 'no-space') return { ok: false, message: ledgerMessage(r.result.error, r.result.storage, r.result.itemId) };
  }
  return { ok: false, message: t('There’s no room in your backpack or the barn.') };
}
