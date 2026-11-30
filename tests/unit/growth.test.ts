import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { cropStage, formatDuration, growthProgress, harvestOutcome, remainingMs, stageForProgress } from '../../src/farming/growth';

const corn = getCrop('corn')!;
const T0 = 1_700_000_000_000;

describe('growth calculations', () => {
  it('progresses linearly with elapsed wall-clock time', () => {
    expect(growthProgress(T0, 100, T0)).toBe(0);
    expect(growthProgress(T0, 100, T0 + 50_000)).toBeCloseTo(0.5);
    expect(growthProgress(T0, 100, T0 + 100_000)).toBe(1);
  });

  it('never goes negative when the clock is earlier than planting time', () => {
    expect(growthProgress(T0, 100, T0 - 999_999)).toBe(0);
    expect(remainingMs(T0, 100, T0 - 999_999)).toBe(100_000);
  });

  it('caps at 1 however long the game was closed (offline progression)', () => {
    expect(growthProgress(T0, 90, T0 + 1000 * 60 * 60 * 24 * 365)).toBe(1);
    expect(cropStage(corn, T0, T0 + 1000 * 60 * 60 * 24 * 30)).toBe('ready');
  });

  it('handles non-finite input safely', () => {
    expect(growthProgress(T0, 100, Number.NaN)).toBe(0);
    expect(growthProgress(T0, 0, T0)).toBe(1);
  });

  it('maps progress to the five visual stages at the configured thresholds', () => {
    const t = [0.12, 0.4, 0.75] as const;
    expect(stageForProgress(0, t)).toBe('seed');
    expect(stageForProgress(0.119, t)).toBe('seed');
    expect(stageForProgress(0.12, t)).toBe('sprout');
    expect(stageForProgress(0.4, t)).toBe('growing');
    expect(stageForProgress(0.75, t)).toBe('mature');
    expect(stageForProgress(0.9999, t)).toBe('mature');
    expect(stageForProgress(1, t)).toBe('ready');
  });

  it('gives the same stage for the same timestamps every time (reload consistency)', () => {
    const now = T0 + 45_000;
    expect(cropStage(corn, T0, now)).toBe(cropStage(corn, T0, now));
  });

  it('reports remaining time until ready', () => {
    expect(remainingMs(T0, 90, T0 + 30_000)).toBe(60_000);
    expect(remainingMs(T0, 90, T0 + 200_000)).toBe(0);
  });
});

describe('harvest outcome and care bonuses', () => {
  it('gives the base yield with no care', () => {
    const h = harvestOutcome(corn, { watered: false, fertilized: false });
    expect(h).toMatchObject({ produceItemId: 'corn', produceQuantity: corn.baseYield, seedItemId: 'seed-corn', seedQuantity: corn.seedReturn, quality: 'normal' });
  });

  it('adds watering and compost bonuses without exceeding one bonus each', () => {
    expect(harvestOutcome(corn, { watered: true, fertilized: false })).toMatchObject({ produceQuantity: corn.baseYield + 1, quality: 'good' });
    expect(harvestOutcome(corn, { watered: false, fertilized: true })).toMatchObject({ produceQuantity: corn.baseYield + 1, quality: 'good' });
    expect(harvestOutcome(corn, { watered: true, fertilized: true })).toMatchObject({ produceQuantity: corn.baseYield + 2, quality: 'premium' });
  });
});

describe('formatDuration', () => {
  it('formats seconds, minutes and hours', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(9_200)).toBe('10s');
    expect(formatDuration(90_000)).toBe('1m 30s');
    expect(formatDuration(3_600_000 * 2 + 60_000 * 5)).toBe('2h 5m');
  });
});
