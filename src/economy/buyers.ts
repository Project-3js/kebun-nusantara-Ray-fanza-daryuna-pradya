import { getItem } from '../config/items';
import { mark } from '../i18n/i18n';

/**
 * v1.12: selling at the market stall is done by the player, one buyer at a time. A buyer asks
 * for some of something the player has; the player picks it from the crates onto the scale and
 * hands it over. The buyer offers a little under the day's price; the player may ask for more,
 * and the buyer's face tells whether there is room. Asked too much twice, the buyer walks off.
 * A buyer served quickly leaves a tip. Pure rules, with the randomness passed in.
 */

/**
 * v1.14: buyers are people who come from other villages, so none shares a villager's name (Bu
 * Sari keeps the stall; Pak Budi is the miller).
 */
export const BUYER_NAMES: readonly string[] = ['Bu Wati', 'Pak Joko', 'Mbak Ayu', 'Kang Ujang', 'Ci Lan', 'Mas Bayu', 'Nek Siti', 'Dik Rara', 'Bu Endang', 'Pak Harun'];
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

/**
 * v1.13: buyers are not all alike. Once the stall is known (BUYER_VARIETY_AFTER pieces sold),
 * some are in a hurry (little patience, a big tip if served fast), some love to haggle (they
 * open low but have room, and take three refusals), and some buy in bulk (more pieces, more
 * patience, and a bonus for the lot instead of a tip). The rest are the ordinary buyers above.
 */
export type BuyerKind = 'regular' | 'hurried' | 'haggler' | 'bulk';

export interface BuyerKindRules {
  patienceMs: number;
  tipWithinMs: number;
  tipShare: number;
  refusalsToLeave: number;
  offerFrom: number;
  offerTo: number;
  maxFrom: number;
  maxTo: number;
  /** Paid on top for the whole lot (a share of the total). */
  bulkBonus: number;
}

export const BUYER_KINDS: Readonly<Record<BuyerKind, BuyerKindRules>> = {
  regular: { patienceMs: BUYER.patienceMs, tipWithinMs: BUYER.tipWithinMs, tipShare: BUYER.tipShare, refusalsToLeave: BUYER.refusalsToLeave, offerFrom: BUYER.offerFrom, offerTo: BUYER.offerTo, maxFrom: BUYER.maxFrom, maxTo: BUYER.maxTo, bulkBonus: 0 },
  hurried: { patienceMs: 18_000, tipWithinMs: 11_000, tipShare: 0.3, refusalsToLeave: 1, offerFrom: 0.9, offerTo: 0.98, maxFrom: 1.0, maxTo: 1.1, bulkBonus: 0 },
  haggler: { patienceMs: 40_000, tipWithinMs: 0, tipShare: 0, refusalsToLeave: 3, offerFrom: 0.62, offerTo: 0.72, maxFrom: 1.05, maxTo: 1.3, bulkBonus: 0 },
  bulk: { patienceMs: 48_000, tipWithinMs: 0, tipShare: 0, refusalsToLeave: 2, offerFrom: 0.82, offerTo: 0.9, maxFrom: 0.95, maxTo: 1.12, bulkBonus: 0.15 },
};

/** Pieces sold (all time) before buyers other than the ordinary ones start to come. */
export const BUYER_VARIETY_AFTER = 8;
/** How often each kind comes, once they do (bulk only when there is enough to sell). */
const KIND_WEIGHTS: ReadonlyArray<readonly [BuyerKind, number]> = [
  ['regular', 0.4],
  ['hurried', 0.22],
  ['haggler', 0.2],
  ['bulk', 0.18],
];
/** A bulk buyer wants at least this many pieces (products: fewer, they're dearer). */
const BULK_MIN = { produce: 5, product: 3 } as const;
const BULK_MAX = { produce: 10, product: 4 } as const;

export function rulesOf(b: Pick<Buyer, 'kind'>): BuyerKindRules {
  return BUYER_KINDS[b.kind];
}

/** What the tengkulak pays, as a share of the day's price: quick, all at once, and cheap. */
export const MIDDLEMAN_SHARE = 0.7;

export function middlemanPrice(dayPrice: number): number {
  return dayPrice > 0 ? Math.max(1, Math.floor(dayPrice * MIDDLEMAN_SHARE)) : 0;
}

export type BuyerLine = 'ask' | 'agreed' | 'too-much' | 'wrong' | 'enough';

export interface Buyer {
  id: number;
  /** v1.13: what sort of buyer (see BUYER_KINDS). */
  kind: BuyerKind;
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

export interface NewBuyerOptions {
  /** Buyers of every kind may come (v1.13: once the stall is known); otherwise only ordinary ones. */
  variety?: boolean;
  /** This kind and no other (for tests and the debug tools). */
  kind?: BuyerKind;
}

/** Which kind comes next, when any may: bulk only if there's enough of something to sell. */
function pickKind(rng: () => number, wanted: readonly StockLine[]): BuyerKind {
  let r = rng();
  for (const [kind, weight] of KIND_WEIGHTS) {
    r -= weight;
    if (r < 0) return kind === 'bulk' && !wanted.some(canBuyInBulk) ? 'regular' : kind;
  }
  return 'regular';
}

function canBuyInBulk(s: StockLine): boolean {
  return s.have >= (getItem(s.itemId)?.kind === 'product' ? BULK_MIN.product : BULK_MIN.produce);
}

/**
 * The next buyer, asking for something the player has (the day's most wanted thing more
 * often), or null when there is nothing a buyer would want. `prefer` (the tutorial's harvest)
 * is asked for when the player has it, by an ordinary buyer.
 */
export function newBuyer(rng: () => number, id: number, stock: readonly StockLine[], now: number, prefer?: string, options: NewBuyerOptions = {}): Buyer | null {
  const all = stock.filter((s) => s.have > 0 && s.price > 0 && buyerWants(s.itemId));
  if (all.length === 0) return null;
  const preferred = prefer ? all.find((s) => s.itemId === prefer) : undefined;
  let kind: BuyerKind = options.kind ?? (options.variety && !preferred ? pickKind(rng, all) : 'regular');
  // A bulk buyer only asks for what there is plenty of.
  const plenty = all.filter(canBuyInBulk);
  if (kind === 'bulk' && plenty.length === 0) kind = 'regular';
  const wanted = kind === 'bulk' ? plenty : all;
  const rules = BUYER_KINDS[kind];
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
  let quantity: number;
  if (kind === 'bulk') {
    const least = product ? BULK_MIN.product : BULK_MIN.produce;
    const most = Math.min(pick.have, product ? BULK_MAX.product : BULK_MAX.produce);
    quantity = least + Math.floor(rng() * (most - least + 1));
  } else {
    // In a hurry: one or two. Otherwise small amounts are asked for more often.
    const most = Math.min(pick.have, kind === 'hurried' ? 2 : product ? 2 : 5);
    quantity = Math.max(1, Math.min(most, 1 + Math.floor(rng() * rng() * most)));
  }
  const offer = Math.max(1, Math.round(pick.price * (rules.offerFrom + (rules.offerTo - rules.offerFrom) * rng())));
  const max = Math.max(offer, Math.round(pick.price * (rules.maxFrom + (rules.maxTo - rules.maxFrom) * rng())));
  return {
    id,
    kind,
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
  if (refusals >= rulesOf(b).refusalsToLeave) return { buyer: { ...b, refusals }, outcome: 'left' };
  return { buyer: { ...b, refusals, line: 'too-much' }, outcome: 'refused' };
}

export function patienceLeftMs(b: Buyer, now: number): number {
  return Math.max(0, rulesOf(b).patienceMs - (now - b.arrivedAt) - b.lostMs);
}

export function canHandOver(b: Buyer): boolean {
  return b.onScale === b.quantity;
}

/**
 * What the sale brings: the agreed price for each piece, a tip if served quickly (a haggler
 * never tips), and for a bulk buyer a bonus for the whole lot.
 */
export function saleOf(b: Buyer, now: number): { unit: number; total: number; tip: number; bonus: number } {
  const rules = rulesOf(b);
  const total = b.offer * b.quantity;
  const quick = rules.tipShare > 0 && now - b.arrivedAt + b.lostMs <= rules.tipWithinMs;
  const tip = quick ? Math.max(1, Math.round(total * rules.tipShare)) : 0;
  const bonus = rules.bulkBonus > 0 ? Math.max(1, Math.round(total * rules.bulkBonus)) : 0;
  return { unit: b.offer, total, tip, bonus };
}

/** What the stall says about a buyer's kind: a short label and what it means (English). */
export const BUYER_KIND_TEXT: Readonly<Record<Exclude<BuyerKind, 'regular'>, { label: string; note: string }>> = {
  hurried: { label: mark('In a hurry'), note: mark('Little patience, but a big tip if you’re quick.') },
  haggler: { label: mark('Loves to haggle'), note: mark('Opens low: ask for more, up to three times.') },
  bulk: { label: mark('Buys in bulk'), note: mark('Wants a lot, and pays a bonus for the whole lot.') },
};

/** What a buyer says, by line (English; translated where shown). */
export const BUYER_LINES: Record<BuyerLine, string> = {
  ask: mark('I’d like {n} {item}, please. {price} each?'),
  agreed: mark('Alright, {price} each.'),
  'too-much': mark('Too pricey! {price} each, no more.'),
  wrong: mark('Not that one, I want {item}.'),
  enough: mark('That’s enough, thank you.'),
};
