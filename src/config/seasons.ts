import { mark } from '../i18n/i18n';
import { DAY_MS } from './environment';

/**
 * The two seasons of Indonesia (v1.4): the rainy season (musim hujan) and the dry season
 * (musim kemarau), alternating every ten game days (four real hours). Like the weather, the
 * season is a function of the clock, shared by every farm. December starts a rainy season, as
 * in the real calendar.
 */

export type SeasonId = 'rainy' | 'dry';

/** Ten game days per season. */
export const SEASON_DAYS = 10;
export const SEASON_MS = SEASON_DAYS * DAY_MS;

/**
 * Seasons began on 1 December 2026 (UTC), with a rainy season. Weather before then is as it
 * always was, so crops that were growing then keep the rain they had.
 */
export const SEASONS_SINCE = Date.UTC(2026, 11, 1);

export const SEASON_NAMES: Readonly<Record<SeasonId, string>> = {
  rainy: mark('Rainy season'),
  dry: mark('Dry season'),
};

/** What each season means for the farm, for the tip under the season pill (v1.9). */
export const SEASON_ABOUT: Readonly<Record<SeasonId, string>> = {
  rainy: mark('Rain waters the crops more often and the paddies run full. Rice, tubers and pineapple planted now give one more at harvest.'),
  dry: mark('It rarely rains: water your crops, and start the pump by the embung for the paddies. Corn, chili, tomatoes and coffee planted now give one more at harvest.'),
};

/**
 * How the season changes the chance of rain and clouds in each weather slot: about two out
 * of three days see rain in the rainy season, one in six in the dry season.
 */
export const SEASON_WEATHER: Readonly<Record<SeasonId, { rain: number; cloudy: number }>> = {
  rainy: { rain: 1.9, cloudy: 1.3 },
  dry: { rain: 0.35, cloudy: 0.7 },
};

/**
 * The season each crop does best in, as farmers in Indonesia plant them: rice, tubers,
 * pineapple and the rhizomes go in with the first rains, and durian, rambutan, mangosteen,
 * salak and tea give most in the wet months; corn (palawija after the rice), chili, tomatoes
 * and strawberries need dry weather (rain rots them and brings disease), and coffee, cloves,
 * pepper and vanilla are picked and dried in the dry season, as is the mango crop. Coconut,
 * banana, cacao, nutmeg and lemongrass bear all year.
 */
export const CROP_SEASON: Readonly<Record<string, SeasonId>> = {
  rice: 'rainy',
  cassava: 'rainy',
  'sweet-potato': 'rainy',
  pineapple: 'rainy',
  'honey-pineapple': 'rainy',
  ginger: 'rainy',
  turmeric: 'rainy',
  'red-ginger': 'rainy',
  durian: 'rainy',
  rambutan: 'rainy',
  mangosteen: 'rainy',
  salak: 'rainy',
  tea: 'rainy',
  corn: 'dry',
  chili: 'dry',
  tomato: 'dry',
  strawberry: 'dry',
  coffee: 'dry',
  'gayo-coffee': 'dry',
  cloves: 'dry',
  pepper: 'dry',
  vanilla: 'dry',
  mango: 'dry',
};

/** Extra harvest for a crop planted in its season. Out of season it grows as usual. */
export const SEASON_YIELD_BONUS = 1;
