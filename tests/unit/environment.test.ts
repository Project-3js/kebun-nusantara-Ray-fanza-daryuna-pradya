import { describe, expect, it } from 'vitest';
import { DAY_MS, WEATHER_SLOT_MS } from '../../src/config/environment';
import { ambienceMix, clockLabel, dayPhase, daylight, nextWeatherChange, rainedOn, timeOfDay, weatherAt } from '../../src/environment/environment';
import { getCrop } from '../../src/config/crops';
import { harvestPlot, isWatered, recommendAction, waterPlot } from '../../src/farming/farming';
import { createContainer } from '../../src/inventory/inventory';

/** Finds the first weather slot at or after `from` with the given weather in the lowland. */
function findSlot(weather: 'rain' | 'sunny', from = 1_700_000_000_000): number {
  let t = Math.ceil(from / WEATHER_SLOT_MS) * WEATHER_SLOT_MS;
  while (weatherAt('tropical-lowland', t) !== weather) t += WEATHER_SLOT_MS;
  return t;
}

describe('weather', () => {
  it('is the same for the same time, on every call', () => {
    for (let i = 0; i < 50; i++) {
      const t = 1_700_000_000_000 + i * 123_457;
      expect(weatherAt('tropical-lowland', t)).toBe(weatherAt('tropical-lowland', t));
    }
  });

  it('rains a plausible share of the time, more in the highlands', () => {
    const count = (region: 'tropical-lowland' | 'highland-plantation'): number => {
      let rain = 0;
      for (let i = 0; i < 4000; i++) if (weatherAt(region, i * WEATHER_SLOT_MS) === 'rain') rain++;
      return rain / 4000;
    };
    const low = count('tropical-lowland');
    const high = count('highland-plantation');
    expect(low).toBeGreaterThan(0.1);
    expect(low).toBeLessThan(0.22);
    expect(high).toBeGreaterThan(low);
  });

  it('tells when it changes next', () => {
    const t = findSlot('sunny');
    const next = nextWeatherChange('tropical-lowland', t);
    expect(next && next.at > t && next.weather !== 'sunny').toBe(true);
  });
});

describe('rain waters crops', () => {
  const corn = getCrop('corn')!;
  const bag = createContainer(12);

  it('counts a crop as watered if it rained while it grew', () => {
    const rainStart = findSlot('rain');
    const plot = { id: 'plot-0-0', state: { kind: 'planted' as const, cropId: 'corn', plantedAt: rainStart + 1000, wateredAt: null, fertilized: false } };
    expect(isWatered(plot, rainStart + 2000)).toBe(true);
    expect(waterPlot(plot, bag, rainStart + 2000)).toEqual({ ok: false, error: 'already-watered' });
    expect(recommendAction(plot, { now: rainStart + 2000, backpack: bag, selectedSeedCropId: null, canWater: 10 }).action).not.toBe('water');
    const r = harvestPlot(plot, bag, rainStart + 1000 + corn.growthDurationSec * 1000);
    expect(r.ok && r.harvest?.quality).toBe('good');
  });

  it('ignores rain that falls after the crop was ready', () => {
    // Plant so the crop is ready just before a rain slot begins.
    const rainStart = findSlot('rain', 1_700_000_000_000 + 3 * WEATHER_SLOT_MS);
    const plantedAt = rainStart - corn.growthDurationSec * 1000 - 5000;
    if (rainedOn('tropical-lowland', plantedAt, plantedAt + corn.growthDurationSec * 1000)) return; // previous slot was also rain; skip
    const plot = { id: 'plot-0-0', state: { kind: 'planted' as const, cropId: 'corn', plantedAt, wateredAt: null, fertilized: false } };
    expect(isWatered(plot, rainStart + 60_000)).toBe(false);
  });
});

describe('day and night', () => {
  it('cycles every game day and labels the time', () => {
    expect(dayPhase(0)).toBe(0);
    expect(dayPhase(DAY_MS / 2)).toBe(0.5);
    expect(dayPhase(DAY_MS * 3 + DAY_MS / 4)).toBeCloseTo(0.25);
    expect(clockLabel(0.5)).toBe('12:00');
    expect(clockLabel(0.25)).toBe('06:00');
    expect(timeOfDay(0.3)).toBe('morning');
    expect(timeOfDay(0.6)).toBe('afternoon');
    expect(timeOfDay(0.78)).toBe('evening');
    expect(timeOfDay(0.95)).toBe('night');
    expect(daylight(0.5)).toBe(1);
    expect(daylight(0)).toBe(0);
  });

  it('mixes ambience by time and weather', () => {
    expect(ambienceMix(0.5, 'sunny').birds).toBeGreaterThan(0.9);
    expect(ambienceMix(0, 'sunny').crickets).toBeGreaterThan(0.9);
    expect(ambienceMix(0.5, 'rain').rain).toBe(1);
    expect(ambienceMix(0.5, 'sunny').rain).toBe(0);
  });
});
