import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { plotLayout } from '../../src/config/gameConfig';
import { TUTORIAL_RIPEN_MAX_SEC, isReady, ripenPlot, tutorialRipenCandidate, type Plot } from '../../src/farming/farming';

/**
 * v1.7: the tutorial's harvest step can skip the wait. The quick crop closest to ready ripens at
 * once (the harvest itself is still the player's to do); paddies, trees and slow crops never do.
 */
const slots = plotLayout();
const field = slots.filter((s) => s.type === 'field' && s.region === 'tropical-lowland');
const paddy = slots.find((s) => s.type === 'paddy')!;
const orchard = slots.find((s) => s.type === 'orchard');
const NOW = 5_000_000;

const planted = (id: string, cropId: string, ago: number, extra: Partial<{ wateredAt: number | null; fertilized: boolean }> = {}): Plot => ({
  id,
  state: { kind: 'planted', cropId, plantedAt: NOW - ago, wateredAt: extra.wateredAt ?? null, fertilized: extra.fertilized ?? false },
});

describe('tutorial: skipping the wait for the harvest', () => {
  it('picks the quick field crop closest to ready, with the time it still needs', () => {
    const plots = [planted(field[0]!.id, 'tomato', 60_000), planted(field[1]!.id, 'corn', 30_000), planted(field[2]!.id, 'chili', 20_000)];
    const pick = tutorialRipenCandidate(plots, NOW)!;
    expect(pick.plotId).toBe(field[1]!.id);
    expect(pick.remainingMs).toBe(getCrop('corn')!.growthDurationSec * 1000 - 30_000);
  });

  it('never a paddy, a tree, a slow crop or one already ready', () => {
    const plots: Plot[] = [
      planted(paddy.id, 'rice', 10_000),
      planted(field[0]!.id, 'corn', 200_000), // ready
      { id: field[1]!.id, state: { kind: 'tilled' } },
    ];
    if (orchard) plots.push(planted(orchard.id, 'banana', 10_000));
    expect(tutorialRipenCandidate(plots, NOW)).toBeNull();
    // Every crop it may ripen is one of the quick ones.
    expect(TUTORIAL_RIPEN_MAX_SEC).toBeLessThanOrEqual(6 * 60);
    expect(getCrop('rice')!.growthDurationSec).toBeGreaterThan(TUTORIAL_RIPEN_MAX_SEC);
  });

  it('ripens it at once and keeps its watering and compost', () => {
    const plot = planted(field[0]!.id, 'corn', 5_000, { wateredAt: NOW - 1_000, fertilized: true });
    expect(isReady(plot, NOW)).toBe(false);
    const ripe = ripenPlot(plot, NOW);
    expect(isReady(ripe, NOW)).toBe(true);
    expect(ripe.state).toMatchObject({ kind: 'planted', cropId: 'corn', wateredAt: NOW - 1_000, fertilized: true });
    // Something not growing is left as it is.
    const tilled: Plot = { id: field[1]!.id, state: { kind: 'tilled' } };
    expect(ripenPlot(tilled, NOW)).toBe(tilled);
  });
});
