/**
 * The market's day (v1.14): buyers no longer step up one after another the moment the last one
 * leaves. They come by while the market is open (06:00 to 18:00 on the farm's clock), only while
 * the farmer is at the market with something to sell, one every so often (20 to 50 seconds),
 * at most three waiting in line, and a limited number a day. Each walks in along the road from
 * the gapura, joins the line at Bu Sari's stall, and is served at the counter. Pure rules; the
 * game holds the line (it isn't saved: buyers are passers-by).
 */

export const MARKET_HOURS = { open: 6, close: 18 } as const;
/** Buyers waiting at the stall at most (the one at the counter included). */
export const QUEUE_MAX = 3;
/** Buyers who come in a day. */
export const BUYERS_PER_DAY = 14;
/** Real time between two buyers setting off for the stall. */
export const ARRIVAL_GAP = { minMs: 20_000, maxMs: 50_000 } as const;
/** The first buyer sets off this soon after the farmer comes to the market. */
export const FIRST_ARRIVAL_MS = 2_500;
/** How far from the stall the farmer may be for buyers to come (metres). */
export const MARKET_NEAR = 30;
/** A buyer behind others in the line gives up after this long. */
export const WAIT_IN_LINE_MS = 90_000;
/** Walking pace of a buyer (metres a second). */
export const BUYER_PACE = 1.3;

export function marketOpen(hour: number): boolean {
  return hour >= MARKET_HOURS.open && hour < MARKET_HOURS.close;
}

/** The wait before the next buyer sets off. */
export function arrivalGap(rng: () => number): number {
  return ARRIVAL_GAP.minMs + (ARRIVAL_GAP.maxMs - ARRIVAL_GAP.minMs) * rng();
}

export interface MarketMoment {
  hour: number;
  /** Buyers already come today. */
  today: number;
  /** In line now, or on the way. */
  inLine: number;
  /** The farmer has something buyers want (backpack or barn). */
  hasStock: boolean;
  /** The farmer is at the market. */
  near: boolean;
}

/** Why no buyer is coming now, if none is; null when one may set off. */
export type MarketPause = 'closed' | 'sold-out' | 'nothing-to-sell' | 'away' | 'line-full';

export function marketPause(m: MarketMoment): MarketPause | null {
  if (!marketOpen(m.hour)) return 'closed';
  if (m.today >= BUYERS_PER_DAY) return 'sold-out';
  if (!m.hasStock) return 'nothing-to-sell';
  if (!m.near) return 'away';
  if (m.inLine >= QUEUE_MAX) return 'line-full';
  return null;
}

/** A point on the ground. */
export interface Waypoint {
  x: number;
  z: number;
}

/** Walks `from` towards `to` by `step` metres; returns where it ends and whether it got there. */
export function stepToward(from: Waypoint, to: Waypoint, step: number): { at: Waypoint; arrived: boolean } {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const d = Math.hypot(dx, dz);
  if (d <= step || d < 1e-6) return { at: { x: to.x, z: to.z }, arrived: true };
  return { at: { x: from.x + (dx / d) * step, z: from.z + (dz / d) * step }, arrived: false };
}

/** How long a walk along these points takes at the buyers' pace (ms). */
export function walkMs(points: readonly Waypoint[]): number {
  let m = 0;
  for (let i = 1; i < points.length; i++) m += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z);
  return (m / BUYER_PACE) * 1000;
}
