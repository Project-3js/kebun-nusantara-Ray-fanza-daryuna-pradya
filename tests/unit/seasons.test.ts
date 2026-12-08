import { describe, expect, it } from 'vitest';
import { CROPS, getCrop } from '../../src/config/crops';
import { DAY_MS, WEATHER_ODDS, WEATHER_SLOT_MS } from '../../src/config/environment';
import { CROP_SEASON, SEASONS_SINCE, SEASON_DAYS, SEASON_MS, SEASON_YIELD_BONUS } from '../../src/config/seasons';
import { plantedInSeason, rainedOn, seasonAt, weatherAt } from '../../src/environment/environment';
import { harvestPlot, isWatered, paddyIrrigated, waterPlot, type Plot } from '../../src/farming/farming';
import { countItem, createContainer } from '../../src/inventory/inventory';

const RAINY = SEASONS_SINCE + DAY_MS / 2;
const DRY = SEASONS_SINCE + SEASON_MS + DAY_MS / 2;

/** Share of weather slots with rain over a stretch of time. */
function rainShare(from: number, to: number): number {
  let rain = 0;
  let n = 0;
  for (let t = from; t < to; t += WEATHER_SLOT_MS) {
    n++;
    if (weatherAt('tropical-lowland', t) === 'rain') rain++;
  }
  return rain / n;
}

/** Only the slots of one kind of season, over many seasons. */
function rainShareIn(season: 'rainy' | 'dry', seasons = 120): number {
  let rain = 0;
  let n = 0;
  for (let k = 0; k < seasons; k++) {
    const start = SEASONS_SINCE + (k * 2 + (season === 'rainy' ? 0 : 1)) * SEASON_MS;
    for (let t = start; t < start + SEASON_MS; t += WEATHER_SLOT_MS) {
      n++;
      if (weatherAt('tropical-lowland', t) === 'rain') rain++;
    }
  }
  return rain / n;
}

describe('seasons (v1.4)', () => {
  it('ten game days of rain, then ten dry, starting with the rains on 1 December 2026', () => {
    expect(SEASON_DAYS).toBe(10);
    expect(SEASON_MS).toBe(10 * 24 * 60_000);
    expect(new Date(SEASONS_SINCE).toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(seasonAt(SEASONS_SINCE)).toEqual({ id: 'rainy', day: 1, endsAt: SEASONS_SINCE + SEASON_MS });
    expect(seasonAt(SEASONS_SINCE + 3 * DAY_MS + 5).day).toBe(4);
    expect(seasonAt(SEASONS_SINCE + SEASON_MS - 1)).toMatchObject({ id: 'rainy', day: 10 });
    expect(seasonAt(SEASONS_SINCE + SEASON_MS)).toMatchObject({ id: 'dry', day: 1 });
    expect(seasonAt(SEASONS_SINCE + 2 * SEASON_MS)).toMatchObject({ id: 'rainy', day: 1 });
  });

  it('the rainy season rains far more than the dry season; before the seasons the weather is as it was', () => {
    const base = WEATHER_ODDS['tropical-lowland'].rain;
    expect(rainShareIn('rainy')).toBeGreaterThan(base * 1.5);
    expect(rainShareIn('dry')).toBeLessThan(base * 0.6);
    // Before seasons began: about the old odds, with no season pattern.
    const before = rainShare(SEASONS_SINCE - 400 * DAY_MS, SEASONS_SINCE);
    expect(Math.abs(before - base)).toBeLessThan(0.03);
  });

  it('every crop with a season exists; the rare kinds follow their parents', () => {
    for (const id of Object.keys(CROP_SEASON)) expect(getCrop(id), id).toBeDefined();
    expect(CROP_SEASON['honey-pineapple']).toBe(CROP_SEASON.pineapple);
    expect(CROP_SEASON['gayo-coffee']).toBe(CROP_SEASON.coffee);
    expect(CROP_SEASON['red-ginger']).toBe(CROP_SEASON.ginger);
    // As in Indonesia: rice with the rains; corn, chili and tomatoes in the dry season.
    expect(CROP_SEASON.rice).toBe('rainy');
    for (const id of ['corn', 'chili', 'tomato', 'strawberry', 'coffee']) expect(CROP_SEASON[id], id).toBe('dry');
    // Some bear all year.
    for (const id of ['coconut', 'banana', 'cacao', 'nutmeg', 'lemongrass']) expect(CROP_SEASON[id], id).toBeUndefined();
    expect(CROPS.length).toBeGreaterThan(Object.keys(CROP_SEASON).length);
  });

  it('a crop planted in its season gives one more; out of season it grows as usual', () => {
    expect(plantedInSeason('corn', DRY)).toBe(true);
    expect(plantedInSeason('corn', RAINY)).toBe(false);
    expect(plantedInSeason('rice', RAINY)).toBe(true);
    expect(plantedInSeason('coconut', RAINY)).toBe(false);
    // Crops planted before seasons began get no bonus.
    expect(plantedInSeason('rice', SEASONS_SINCE - DAY_MS)).toBe(false);
    const harvest = (plantedAt: number): number => {
      const plot: Plot = { id: 'plot-0-0', state: { kind: 'planted', cropId: 'corn', plantedAt, wateredAt: plantedAt, fertilized: false } };
      const r = harvestPlot(plot, createContainer(12), plantedAt + getCrop('corn')!.growthDurationSec * 1000);
      if (!r.ok) throw new Error(r.error);
      return countItem(r.backpack, 'corn');
    };
    expect(harvest(DRY) - harvest(RAINY)).toBe(SEASON_YIELD_BONUS);
  });

  it('paddies are irrigated in the rainy season; in the dry season rice needs watering', () => {
    expect(paddyIrrigated(RAINY)).toBe(true);
    expect(paddyIrrigated(DRY)).toBe(false);
    const rice = getCrop('rice')!;
    // A dry-season stretch with no rain over the whole growth time.
    let plantedAt = DRY;
    while (rainedOn('tropical-lowland', plantedAt, plantedAt + rice.growthDurationSec * 1000)) plantedAt += WEATHER_SLOT_MS;
    expect(seasonAt(plantedAt).id).toBe('dry');
    const plot: Plot = { id: 'paddy-0', state: { kind: 'planted', cropId: 'rice', plantedAt, wateredAt: null, fertilized: false } };
    expect(isWatered(plot, plantedAt + 60_000)).toBe(false);
    const watered = waterPlot(plot, createContainer(12), plantedAt + 60_000);
    expect(watered.ok && isWatered(watered.plot, plantedAt + 60_000)).toBe(true);
    // The same paddy planted in the rains is watered by the pipe.
    const rainy: Plot = { id: 'paddy-0', state: { kind: 'planted', cropId: 'rice', plantedAt: RAINY, wateredAt: null, fertilized: false } };
    expect(isWatered(rainy, RAINY + 60_000)).toBe(true);
  });
});
