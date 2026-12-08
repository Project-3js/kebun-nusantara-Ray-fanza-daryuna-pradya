import { SEASON_YIELD_BONUS } from '../config/seasons';
import type { CropDefinition, GrowthStage } from '../config/crops';
import { t } from '../i18n/i18n';

/**
 * Growth is a pure function of timestamps. Nothing here depends on frame time or running
 * timers, so the same answer comes back after a reload, after hours offline, or in tests.
 */

export function growthProgress(plantedAt: number, durationSec: number, now: number): number {
  if (!(durationSec > 0)) return 1;
  const elapsed = now - plantedAt;
  if (!Number.isFinite(elapsed) || elapsed <= 0) return 0;
  return Math.min(1, elapsed / (durationSec * 1000));
}

export function stageForProgress(progress: number, thresholds: readonly [number, number, number]): GrowthStage {
  if (progress >= 1) return 'ready';
  if (progress >= thresholds[2]) return 'mature';
  if (progress >= thresholds[1]) return 'growing';
  if (progress >= thresholds[0]) return 'sprout';
  return 'seed';
}

export function cropStage(crop: CropDefinition, plantedAt: number, now: number): GrowthStage {
  return stageForProgress(growthProgress(plantedAt, crop.growthDurationSec, now), crop.stageThresholds);
}

export function remainingMs(plantedAt: number, durationSec: number, now: number): number {
  const end = plantedAt + durationSec * 1000;
  return Math.max(0, end - Math.max(now, plantedAt));
}

export type HarvestQuality = 'normal' | 'good' | 'premium';

export interface HarvestOutcome {
  produceItemId: string;
  produceQuantity: number;
  seedItemId: string;
  seedQuantity: number;
  quality: HarvestQuality;
  /** Grain the birds ate before the harvest (v1.7). */
  lostToBirds?: number;
}

/** What a harvest gives. A crop planted in its season (v1.4) gives one more. */
export function harvestOutcome(crop: CropDefinition, care: { watered: boolean; fertilized: boolean; inSeason?: boolean }): HarvestOutcome {
  const bonus = (care.watered ? crop.care.wateredYieldBonus : 0) + (care.fertilized ? crop.care.fertilizedYieldBonus : 0) + (care.inSeason ? SEASON_YIELD_BONUS : 0);
  const quality: HarvestQuality = care.watered && care.fertilized ? 'premium' : care.watered || care.fertilized ? 'good' : 'normal';
  return {
    produceItemId: crop.id,
    produceQuantity: crop.baseYield + bonus,
    seedItemId: crop.seed.itemId,
    seedQuantity: crop.seedReturn,
    quality,
  };
}

export function formatDuration(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return t('{h}h {m}m', { h, m });
  if (m > 0) return t('{m}m {s}s', { m, s: s.toString().padStart(2, '0') });
  return t('{s}s', { s });
}
