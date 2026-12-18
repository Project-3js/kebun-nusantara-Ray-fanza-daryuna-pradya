import { getItem } from '../config/items';
import { mark } from '../i18n/i18n';

/**
 * v1.12: selling at the market stall is done by the player, one buyer at a time. A buyer asks
 * for some of something the player has; the player picks it from the crates onto the scale and
 * hands it over. The buyer offers a little under the day's price; the player may ask for more,
 * and the buyer's face tells whether there is room. Asked too much twice, the buyer walks off.
 * A buyer served quickly leaves a tip. Pure rules, with the randomness passed in.
 */

export const BUYER_NAMES: readonly string[] = ['Bu Sari', 'Pak Budi', 'Mbak Ayu', 'Kang Ujang', 'Ci Lan', 'Mas Bayu', 'Nek Siti', 'Dik Rara', 'Bu Endang', 'Pak Harun'];
/** Faces to draw: headscarf, cap, bare hair... */
export const BUYER_LOOKS = 6;

export const BUYER = {
  patienceMs: 32_000,
  /** Served within this, a buyer tips. */
  tipWithinMs: 14_000,
  tipShare: 0.1,
  /** A wrong pick uses up this much of a buyer's patience. */
  wrongPickMs: 4_000,
  /** The next buyer steps up after this. */
  gapMs: 1_200,
  /** Asked too much this many times, a buyer leaves. */
  refusalsToLeave: 2,
  /** The opening offer and the most a buyer would pay, as shares of the day's price. */
  offerFrom: 0.8,
  offerTo: 0.92,
  maxFrom: 1.0,
  maxTo: 1.32,
  /** Each ask for more adds this share of the day's price (at least 1 coin). */
  askStep: 0.1,
} as const;

/** What the tengkulak pays, as a share of the day's price: quick, all at once, and cheap. */
export const MIDDLEMAN_SHARE = 0.7;

export function middlemanPrice(dayPrice: number): number {
  return dayPrice > 0 ? Math.max(1, Math.floor(dayPrice * MIDDLEMAN_SHARE)) : 0;
}

export type BuyerLine = 'ask' | 'agreed' | 'too-much' | 'wrong' | 'enough';

export interface Buyer {
  id: number;
  name: string;
  look: number;
  itemId: string;
  quantity: number;
  /** The day's price, per piece, when the buyer came. */
  price: number;
  /** What the buyer will pay now, per piece. */
  offer: number;
  /** The most the buyer would pay, per piece (hidden). */
  max: number;
  refusals: number;
  onScale: number;
  arrivedAt: number;
  /** Patience used up by wrong picks. */
  lostMs: number;
  line: BuyerLine;
}

/** What the player has that a buyer might want: harvest, fish and products. */
export interface StockLine {
  itemId: string;
  have: number;
  price: number;
  hot?: boolean;
}

const BUYABLE_KINDS = new Set(['produce', 'product', 'fish']);

export function buyerWants(itemId: string): boolean {
  const kind = getItem(itemId)?.kind;
  return kind !== undefined && BUYABLE_KINDS.has(kind);
}

/**
 * The next buyer, asking for something the player has (the day's most wanted thing more
 * often), or null when there is nothing a buyer would want. `prefer` (the tutorial's harvest)
 * is asked for when the player has it.
 */
export function newBuyer(rng: () => number, id: number, stock: readonly StockLine[], now: number, prefer?: string): Buyer | null {
  const wanted = stock.filter((s) => s.have > 0 && s.price > 0 && buyerWants(s.itemId));
  if (wanted.length === 0) return null;
  const preferred = prefer ? wanted.find((s) => s.itemId === prefer) : undefined;
  let pick = preferred;
  if (!pick) {
    const weights = wanted.map((s) => (s.hot ? 3 : 1));
    let r = rng() * weights.reduce((a, b) => a + b, 0);
    pick = wanted[wanted.length - 1]!;
    for (let i = 0; i < wanted.length; i += 1) {
      r -= weights[i]!;
      if (r < 0) {
        pick = wanted[i]!;
        break;
      }
    }
  }
  const product = getItem(pick.itemId)?.kind === 'product';
  const most = Math.min(pick.have, product ? 2 : 5);
  // Small amounts are asked for more often.
  const quantity = Math.max(1, Math.min(most, 1 + Math.floor(rng() * rng() * most)));
  const offer = Math.max(1, Math.round(pick.price * (BUYER.offerFrom + (BUYER.offerTo - BUYER.offerFrom) * rng())));
  const max = Math.max(offer, Math.round(pick.price * (BUYER.maxFrom + (BUYER.maxTo - BUYER.maxFrom) * rng())));
  return {
    id,
    name: BUYER_NAMES[Math.floor(rng() * BUYER_NAMES.length)]!,
    look: Math.floor(rng() * BUYER_LOOKS),
    itemId: pick.itemId,
    quantity,
    price: pick.price,
    offer,
    max,
    refusals: 0,
    onScale: 0,
    arrivedAt: now,
    lostMs: 0,
    line: 'ask',
  };
}

export function askStep(b: Buyer): number {
  return Math.max(1, Math.round(b.price * BUYER.askStep));
}

/** How the buyer looks: pleased (there is room to ask), unsure (there isn't), or cross. */
export function buyerMood(b: Buyer): 'happy' | 'unsure' | 'cross' {
  if (b.refusals > 0) return 'cross';
  return b.offer + askStep(b) <= b.max ? 'happy' : 'unsure';
}

/** The player puts one of `itemId` on the scale: the right thing, or a wrong pick. */
export function pickItem(b: Buyer, itemId: string): Buyer {
  if (itemId !== b.itemId) return { ...b, lostMs: b.lostMs + BUYER.wrongPickMs, line: 'wrong' };
  if (b.onScale >= b.quantity) return { ...b, line: 'enough' };
  return { ...b, onScale: b.onScale + 1, line: b.line === 'wrong' || b.line === 'enough' ? 'ask' : b.line };
}

/** One back off the scale. */
export function unpickItem(b: Buyer): Buyer {
  return b.onScale > 0 ? { ...b, onScale: b.onScale - 1 } : b;
}

/** The player asks a better price: agreed, refused (the offer stands), or the buyer leaves. */
export function askMore(b: Buyer): { buyer: Buyer; outcome: 'agreed' | 'refused' | 'left' } {
  const ask = b.offer + askStep(b);
  if (ask <= b.max) return { buyer: { ...b, offer: ask, line: 'agreed' }, outcome: 'agreed' };
  const refusals = b.refusals + 1;
  if (refusals >= BUYER.refusalsToLeave) return { buyer: { ...b, refusals }, outcome: 'left' };
  return { buyer: { ...b, refusals, line: 'too-much' }, outcome: 'refused' };
}

export function patienceLeftMs(b: Buyer, now: number): number {
  return Math.max(0, BUYER.patienceMs - (now - b.arrivedAt) - b.lostMs);
}

export function canHandOver(b: Buyer): boolean {
  return b.onScale === b.quantity;
}

/** What the sale brings: the agreed price for each piece, and a tip if served quickly. */
export function saleOf(b: Buyer, now: number): { unit: number; total: number; tip: number } {
  const total = b.offer * b.quantity;
  const quick = now - b.arrivedAt + b.lostMs <= BUYER.tipWithinMs;
  const tip = quick ? Math.max(1, Math.round(total * BUYER.tipShare)) : 0;
  return { unit: b.offer, total, tip };
}

/** What a buyer says, by line (English; translated where shown). */
export const BUYER_LINES: Record<BuyerLine, string> = {
  ask: mark('I’d like {n} {item}, please. {price} each?'),
  agreed: mark('Alright, {price} each.'),
  'too-much': mark('Too pricey! {price} each, no more.'),
  wrong: mark('Not that one, I want {item}.'),
  enough: mark('That’s enough, thank you.'),
};
