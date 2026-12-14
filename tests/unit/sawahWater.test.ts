import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { SEASONS_SINCE, SEASON_MS } from '../../src/config/seasons';
import { createContainer } from '../../src/inventory/inventory';
import { rainedOn, seasonAt } from '../../src/environment/environment';
import {
  PADDY_PUMP_MESSAGE,
  isWatered,
  paddiesFlooded,
  paddyNeedsWater,
  performAction,
  pumpWater,
  recommendAction,
  resolveAction,
  type ActionContext,
  type Plot,
} from '../../src/farming/farming';

/**
 * v1.7: the paddies' water makes sense. In the rainy season they are rain-fed and stay flooded;
 * in the dry season nothing comes by itself, and the pump by the embung lifts water to them.
 * The watering can is for the field, not for paddies.
 */
const rice = getCrop('rice')!;
const GROW = rice.growthDurationSec * 1000;

/** A moment in the dry season after which no rain falls on the lowland while rice grows. */
function dryWindow(): number {
  for (let k = 1; k < 40; k += 2) {
    const start = SEASONS_SINCE + k * SEASON_MS;
    for (let t = start + 60_000; t < start + SEASON_MS - GROW; t += 5 * 60_000) if (!rainedOn('tropical-lowland', t, t + GROW)) return t;
  }
  throw new Error('no dry window');
}
const DRY = dryWindow();
const RAINY = SEASONS_SINCE + 2 * SEASON_MS + 60_000;

const planted = (id: string, at: number, extra: Partial<{ wateredAt: number | null; fertilized: boolean }> = {}): Plot => ({
  id,
  state: { kind: 'planted', cropId: id.startsWith('paddy') ? 'rice' : 'corn', plantedAt: at, wateredAt: extra.wateredAt ?? null, fertilized: extra.fertilized ?? false },
});
const ctx = (now: number, over: Partial<ActionContext> = {}): ActionContext => ({ now, backpack: createContainer(12), selectedSeedCropId: null, canWater: 5, ...over });

describe('the sawah’s water (v1.7)', () => {
  it('the seasons are as the test needs them', () => {
    expect(seasonAt(DRY).id).toBe('dry');
    expect(seasonAt(RAINY).id).toBe('rainy');
  });

  it('rainy season: rain-fed, ploughed paddies stand under water, planted rice needs nothing', () => {
    expect(paddiesFlooded(RAINY)).toBe(true);
    const p = planted('paddy-0', RAINY);
    expect(isWatered(p, RAINY + 1000)).toBe(true);
    expect(paddyNeedsWater(p, RAINY + 1000)).toBe(false);
  });

  it('dry season: ploughed paddies are not flooded, and planted rice needs the pump', () => {
    expect(paddiesFlooded(DRY)).toBe(false);
    const p = planted('paddy-0', DRY);
    expect(isWatered(p, DRY + 1000)).toBe(false);
    expect(paddyNeedsWater(p, DRY + 1000)).toBe(true);
    // Not once it is ripe (drained for the harvest), and not a field plot.
    expect(paddyNeedsWater(p, DRY + GROW)).toBe(false);
    expect(paddyNeedsWater(planted('plot-0-0', DRY), DRY + 1000)).toBe(false);
  });

  it('the pump floods every paddy that needs water, and nothing else', () => {
    const now = DRY + 2000;
    const plots: Plot[] = [
      planted('paddy-0', DRY),
      planted('paddy-1', DRY, { wateredAt: DRY + 500 }),
      planted('paddy-2', DRY - GROW), // ripe
      { id: 'paddy-3', state: { kind: 'tilled' } },
      planted('paddy-4', DRY, { fertilized: true }),
      planted('plot-0-0', DRY),
    ];
    const out = pumpWater(plots, now);
    expect(out.watered).toEqual(['paddy-0', 'paddy-4']);
    expect(out.plots[0]!.state).toMatchObject({ kind: 'planted', wateredAt: now });
    expect(out.plots[4]!.state).toMatchObject({ kind: 'planted', wateredAt: now, fertilized: true });
    for (const i of [1, 2, 3, 5]) expect(out.plots[i]).toBe(plots[i]);
    expect(out.plots.every((p) => !paddyNeedsWater(p, now))).toBe(true);
    // Nothing to do: the same plots back.
    expect(pumpWater(out.plots, now).watered).toEqual([]);
  });

  it('the watering can is refused for paddies, with the way to the pump; the field is watered as before', () => {
    const p = planted('paddy-0', DRY);
    const now = DRY + 1000;
    expect(performAction('water', p, ctx(now))).toEqual({ ok: false, error: 'use-pump' });
    const auto = recommendAction(p, ctx(now));
    expect(auto).toMatchObject({ action: null, enabled: false, label: 'Needs water', reason: PADDY_PUMP_MESSAGE });
    // The can picked by hand falls back to the same advice.
    expect(resolveAction(p, 'can', ctx(now))).toMatchObject({ action: null, reason: PADDY_PUMP_MESSAGE });
    // With compost in the backpack, compost is offered meanwhile.
    const withCompost = ctx(now, { backpack: createContainer(12, [{ itemId: 'fertilizer', quantity: 1 }]) });
    expect(recommendAction(p, withCompost).action).toBe('fertilize');
    // A field crop still takes the can.
    expect(resolveAction(planted('plot-0-0', DRY), 'can', ctx(now))).toMatchObject({ action: 'water', enabled: true });
  });
});
