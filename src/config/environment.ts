import type { RegionId } from './crops';

/** Weather and the day–night cycle. Both are pure functions of the wall clock. */

/** One game day lasts 24 real minutes: one real minute is one game hour. */
export const DAY_MS = 24 * 60_000;

/** Weather is decided per slot of this length. */
export const WEATHER_SLOT_MS = 8 * 60_000;

export type Weather = 'sunny' | 'cloudy' | 'rain';

/** Chance of rain and of clouds per slot. The highlands are wetter. */
export const WEATHER_ODDS: Readonly<Record<RegionId, { rain: number; cloudy: number }>> = {
  'tropical-lowland': { rain: 0.16, cloudy: 0.26 },
  'highland-plantation': { rain: 0.28, cloudy: 0.32 },
  'spice-garden': { rain: 0.22, cloudy: 0.3 },
  'fruit-orchard': { rain: 0.14, cloudy: 0.24 },
};

/** When sleeping ends, in game hours (default 06:00). */
export const WAKE_HOUR = 6;

/**
 * Bed is available from this game hour until the wake hour (18:00 to 06:00 by default). It
 * keeps sleep a way to end the evening rather than an unlimited fast-forward: one sleep skips
 * at most 12 game hours, once per game night.
 */
export const BEDTIME_HOUR = 18;
