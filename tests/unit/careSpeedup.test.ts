import { describe, expect, it } from 'vitest';
import { CROPS, getCrop, harvestXp } from '../../src/config/crops';
import { rainedOn } from '../../src/environment/environment';
import { COMPOST_SPEEDUP, WATER_SPEEDUP, growthSeconds, isReady, isWatered, plotProgress, plotRemainingMs, plotStage, type Plot } from '../../src/farming/farming';

/**
 * v1.8: crops grow faster. The times were cut (short crops by about half, long ones to about a
 * third), and watering and compost each made a crop grow 15% faster. v1.9.1: watering makes it
 * grow 35% faster (compost stays 15%), so a watered corn is ready in about 40 seconds, and with
 * compost too in half its time.
 */

const corn = getCrop('corn')!;
const BASE = corn.growthDurationSec * 1000;

/** A moment after which no rain falls on the lowland for a while, so only the player waters. */
function dryFrom(span: number): number {
  for (let t = 1_800_000_000_000; t < 1_800_000_000_000 + 30 * 86_400_000; t += 60_000) if (!rainedOn('tropical-lowland', t, t + span)) return t;
  throw new Error('no dry spell');
}
/** A moment when it is raining on the lowland. */
function raining(): number {
  for (let t = 1_800_000_000_000; t < 1_800_000_000_000 + 30 * 86_400_000; t += 60_000) if (rainedOn('tropical-lowland', t, t)) return t;
  throw new Error('no rain');
}

const T0 = dryFrom(4 * BASE);
const planted = (over: Partial<{ cropId: string; plantedAt: number; wateredAt: number | null; fertilized: boolean }> = {}): Plot => ({
  id: 'p',
  state: { kind: 'planted', cropId: over.cropId ?? 'corn', plantedAt: over.plantedAt ?? T0, wateredAt: over.wateredAt ?? null, fertilized: over.fertilized ?? false },
});

describe('care makes crops grow faster (v1.8, watering stronger in v1.9.1)', () => {
  it('watering takes 35% off the growing time, compost 15%, both half', () => {
    expect(WATER_SPEEDUP).toBe(0.35);
    expect(COMPOST_SPEEDUP).toBe(0.15);
    expect(growthSeconds(planted(), T0)).toBe(corn.growthDurationSec);
    expect(growthSeconds(planted({ wateredAt: T0 }), T0)).toBeCloseTo(corn.growthDurationSec * 0.65);
    expect(growthSeconds(planted({ fertilized: true }), T0)).toBeCloseTo(corn.growthDurationSec * 0.85);
    expect(growthSeconds(planted({ wateredAt: T0, fertilized: true }), T0)).toBeCloseTo(corn.growthDurationSec * 0.5);
  });

  it('corn: a minute, 39 seconds watered, 30 with compost too', () => {
    expect(corn.growthDurationSec).toBe(60);
    expect(growthSeconds(planted({ wateredAt: T0 }), T0)).toBeCloseTo(39);
    expect(growthSeconds(planted({ wateredAt: T0, fertilized: true }), T0)).toBeCloseTo(30);
  });

  it('a crop with both is ready at half its time, not before', () => {
    const plot = planted({ wateredAt: T0, fertilized: true });
    expect(isReady(plot, T0 + BASE * 0.5 - 50)).toBe(false);
    expect(isReady(plot, T0 + BASE * 0.5)).toBe(true);
    expect(plotRemainingMs(plot, T0)).toBeCloseTo(BASE * 0.5, -1);
    // Watered only, at 65%.
    expect(isReady(planted({ wateredAt: T0 }), T0 + BASE * 0.65 - 50)).toBe(false);
    expect(isReady(planted({ wateredAt: T0 }), T0 + BASE * 0.65)).toBe(true);
    // Without care it takes the full time.
    expect(isReady(planted(), T0 + BASE - 50)).toBe(false);
    expect(isReady(planted(), T0 + BASE)).toBe(true);
  });

  it('watering late brings the harvest nearer at once, and growth never goes backwards', () => {
    const half = T0 + BASE / 2;
    const dry = planted();
    expect(plotRemainingMs(dry, half)).toBeCloseTo(BASE / 2, -1);
    const wet = planted({ wateredAt: half });
    expect(plotRemainingMs(wet, half)).toBeCloseTo(BASE * 0.15, -1);
    // Watered past 65% of its time, it is ready at once.
    expect(isReady(planted({ wateredAt: T0 + BASE * 0.7 }), T0 + BASE * 0.7)).toBe(true);
    // Progress over time, with water and then compost added along the way, only ever rises.
    let last = 0;
    for (let t = T0; t <= T0 + BASE; t += BASE / 40) {
      const plot = planted({ wateredAt: t >= half ? half : null, fertilized: t >= T0 + BASE * 0.6 });
      const p = plotProgress(plot, t);
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
    }
    expect(last).toBe(1);
  });

  it('rain counts as watering', () => {
    const wetAt = raining();
    const plot = planted({ plantedAt: wetAt });
    expect(isWatered(plot, wetAt)).toBe(true);
    expect(growthSeconds(plot, wetAt)).toBeCloseTo(corn.growthDurationSec * 0.65);
  });

  it('the growth stage follows the faster growth', () => {
    const at = T0 + BASE * 0.42;
    expect(plotStage(planted(), at)).toBe('growing');
    expect(plotStage(planted({ wateredAt: T0, fertilized: true }), at)).toBe('mature');
    expect(plotStage(planted({ wateredAt: T0, fertilized: true }), T0 + BASE * 0.5)).toBe('ready');
    expect(plotStage({ id: 'p', state: { kind: 'tilled' } }, at)).toBeNull();
  });

  it('anything not growing has no growth', () => {
    expect(growthSeconds({ id: 'p', state: { kind: 'tilled' } }, T0)).toBe(0);
    expect(growthSeconds(planted({ cropId: 'nonexistent' }), T0)).toBe(0);
    expect(isReady(planted({ cropId: 'nonexistent' }), T0 + 10 * BASE)).toBe(false);
    expect(plotProgress({ id: 'p', state: { kind: 'wild' } }, T0)).toBe(0);
  });
});

describe('the v1.8 growing times', () => {
  /** v1.7's times (seconds), to check the cut. */
  const V17: Record<string, number> = {
    corn: 90, chili: 240, tomato: 360, rice: 420, 'sweet-potato': 600, cassava: 900, pineapple: 1500,
    banana: 1200, mango: 2400, coconut: 2700, cacao: 3000, strawberry: 720, tea: 1500, coffee: 2400,
    lemongrass: 600, ginger: 900, turmeric: 900, pepper: 1800, vanilla: 2700, cloves: 3600, nutmeg: 4200,
    salak: 1800, rambutan: 3000, mangosteen: 3600, durian: 5400, 'honey-pineapple': 1800, 'gayo-coffee': 2700, 'red-ginger': 1200,
  };

  it('every crop grows faster: short ones by about half, long ones to about a third', () => {
    expect(CROPS.map((c) => c.id).sort()).toEqual(Object.keys(V17).sort());
    for (const c of CROPS) {
      const cut = c.growthDurationSec / V17[c.id]!;
      expect(cut, c.id).toBeGreaterThanOrEqual(0.3);
      expect(cut, c.id).toBeLessThanOrEqual(0.7);
      if (V17[c.id]! >= 40 * 60) expect(cut, `${c.id} is a long crop`).toBeLessThanOrEqual(0.42);
      if (V17[c.id]! <= 10 * 60) expect(cut, `${c.id} is a short crop`).toBeGreaterThanOrEqual(0.45);
    }
  });

  it('keeps their order: a crop that took longer still takes at least as long', () => {
    for (const a of CROPS) for (const b of CROPS) if (V17[a.id]! < V17[b.id]!) expect(a.growthDurationSec, `${a.id} vs ${b.id}`).toBeLessThanOrEqual(b.growthDurationSec);
  });

  it('harvest XP follows the time; nothing takes more than half an hour', () => {
    for (const c of CROPS) {
      expect(harvestXp(c)).toBe(Math.min(40, Math.max(2, Math.round(c.growthDurationSec / 60))));
      expect(c.growthDurationSec).toBeLessThanOrEqual(30 * 60);
    }
    expect(harvestXp(corn)).toBe(2);
  });
});
