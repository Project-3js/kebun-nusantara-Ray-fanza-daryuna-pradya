import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { ARRIVAL_GAP, BUYERS_PER_DAY, QUEUE_MAX, arrivalGap, marketOpen, marketPause, stepToward, walkMs, type MarketMoment, type Waypoint } from '../../src/economy/marketDay';
import { MARKET } from '../../src/npc/places';
import { overlaps } from '../../src/world/colliders';
import { FACILITY_SITES, insideMarketSquare } from '../../src/world/layout';
import { BUYER_LINE, BUYER_ROAD, wayIn, wayOut } from '../../src/world/marketCrowd';
import { World } from '../../src/world/World';

const open: MarketMoment = { hour: 10, today: 0, inLine: 0, hasStock: true, near: true };

describe('the market day (v1.14): buyers come at a sensible pace, not one after another', () => {
  it('is open from 06:00 to 18:00', () => {
    expect(marketOpen(5.99)).toBe(false);
    expect(marketOpen(6)).toBe(true);
    expect(marketOpen(17.99)).toBe(true);
    expect(marketOpen(18)).toBe(false);
    expect(marketOpen(23)).toBe(false);
  });

  it('a buyer sets off only while open, with stock, with the farmer there and room in the line', () => {
    expect(marketPause(open)).toBeNull();
    expect(marketPause({ ...open, hour: 20 })).toBe('closed');
    expect(marketPause({ ...open, today: BUYERS_PER_DAY })).toBe('sold-out');
    expect(marketPause({ ...open, hasStock: false })).toBe('nothing-to-sell');
    expect(marketPause({ ...open, near: false })).toBe('away');
    expect(marketPause({ ...open, inLine: QUEUE_MAX })).toBe('line-full');
    expect(marketPause({ ...open, inLine: QUEUE_MAX - 1 })).toBeNull();
    // Closed comes first: at night nobody comes, whatever else holds.
    expect(marketPause({ hour: 2, today: 99, inLine: 9, hasStock: false, near: false })).toBe('closed');
  });

  it('buyers set off 20 to 50 seconds apart, so a day has a limited number of them', () => {
    expect(arrivalGap(() => 0)).toBe(ARRIVAL_GAP.minMs);
    expect(arrivalGap(() => 0.999999)).toBeCloseTo(ARRIVAL_GAP.maxMs, -1);
    expect(ARRIVAL_GAP.minMs).toBeGreaterThanOrEqual(20_000);
    expect(BUYERS_PER_DAY).toBeLessThanOrEqual(20);
    expect(QUEUE_MAX).toBe(3);
  });

  it('walks a step at a time and arrives exactly', () => {
    const a: Waypoint = { x: 0, z: 0 };
    const half = stepToward(a, { x: 2, z: 0 }, 1);
    expect(half.arrived).toBe(false);
    expect(half.at.x).toBeCloseTo(1);
    const there = stepToward(half.at, { x: 2, z: 0 }, 1.5);
    expect(there).toEqual({ at: { x: 2, z: 0 }, arrived: true });
    expect(walkMs([a, { x: 1.3, z: 0 }])).toBeCloseTo(1000);
  });
});

describe('the buyers’ way to the stall', () => {
  const world = new World(new AssetCache(), 1);
  const colliders = world.colliders;
  const R = 0.28;

  function clear(points: readonly Waypoint[]): string[] {
    const hits: string[] = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
      for (let k = 0; k <= n; k++) {
        const p = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n };
        if (colliders.some((c) => overlaps(p, R, c))) hits.push(`${p.x.toFixed(1)},${p.z.toFixed(1)}`);
      }
    }
    return hits;
  }

  it('comes in from outside the gapura and ends in the line, walking through nothing', () => {
    expect(BUYER_ROAD[0]!.x).toBeLessThan(-36);
    for (let slot = 0; slot < QUEUE_MAX; slot++) {
      const path = wayIn(slot);
      expect(path.at(-1)).toEqual(BUYER_LINE[slot]);
      expect(clear(path)).toEqual([]);
      expect(walkMs(path)).toBeLessThan(20_000);
    }
  });

  it('leaves the line back out the way it came, walking through nothing', () => {
    for (let slot = 0; slot < QUEUE_MAX; slot++) {
      const path = wayOut(slot);
      expect(path[0]).toEqual(BUYER_LINE[slot]);
      expect(path.at(-1)!.x).toBeLessThan(-40);
      expect(clear(path)).toEqual([]);
    }
  });

  it('the line stands on the square in front of the counter, a step apart, the first one across from the farmer', () => {
    for (const s of BUYER_LINE) expect(insideMarketSquare(s.x, s.z)).toBe(true);
    for (let i = 1; i < BUYER_LINE.length; i++) {
      const a = BUYER_LINE[i - 1]!;
      const b = BUYER_LINE[i]!;
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.9);
    }
    const stall = FACILITY_SITES.market;
    const first = BUYER_LINE[0]!;
    // The stall faces north (rotY π): the line is north of it, the farmer south, behind the counter.
    expect(first.z).toBeLessThan(stall.z);
    expect(MARKET.seller.z).toBeGreaterThan(stall.z);
    expect(Math.abs(first.x - MARKET.seller.x)).toBeLessThan(0.3);
    expect(Math.hypot(first.x - MARKET.seller.x, first.z - MARKET.seller.z)).toBeLessThan(3.2);
  });
});
