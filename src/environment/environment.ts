import type { RegionId } from '../config/crops';
import { DAY_MS, WEATHER_ODDS, WEATHER_SLOT_MS, type Weather } from '../config/environment';

/**
 * Weather and time of day. Both are deterministic functions of the wall clock, so every
 * device, every reload and every offline catch-up agrees on whether it rained.
 */

/** A stable pseudo-random number in [0, 1) for a weather slot. */
function slotNoise(slot: number): number {
  let h = Math.imul(slot ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function weatherSlot(t: number): number {
  return Math.floor(t / WEATHER_SLOT_MS);
}

/** The same noise is used for every region, so rain sweeps across the map together. */
export function weatherAt(region: RegionId, t: number): Weather {
  const u = slotNoise(weatherSlot(t));
  const odds = WEATHER_ODDS[region];
  if (u < odds.rain) return 'rain';
  if (u < odds.rain + odds.cloudy) return 'cloudy';
  return 'sunny';
}

/** Did it rain at any moment in [from, to]? */
export function rainedOn(region: RegionId, from: number, to: number): boolean {
  if (!(to >= from)) return false;
  for (let slot = weatherSlot(from); slot <= weatherSlot(to); slot++) {
    if (weatherAt(region, slot * WEATHER_SLOT_MS) === 'rain') return true;
  }
  return false;
}

/** When the current weather changes next, and to what. */
export function nextWeatherChange(region: RegionId, t: number): { at: number; weather: Weather } | null {
  const now = weatherAt(region, t);
  for (let slot = weatherSlot(t) + 1; slot < weatherSlot(t) + 30; slot++) {
    const w = weatherAt(region, slot * WEATHER_SLOT_MS);
    if (w !== now) return { at: slot * WEATHER_SLOT_MS, weather: w };
  }
  return null;
}

/** 0 = midnight, 0.5 = noon. */
export function dayPhase(t: number): number {
  const p = (t % DAY_MS) / DAY_MS;
  return p < 0 ? p + 1 : p;
}

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export function timeOfDay(phase: number): TimeOfDay {
  if (phase >= 0.22 && phase < 0.47) return 'morning';
  if (phase >= 0.47 && phase < 0.72) return 'afternoon';
  if (phase >= 0.72 && phase < 0.84) return 'evening';
  return 'night';
}

export function clockLabel(phase: number): string {
  const minutes = Math.floor(phase * 24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Daylight from 0 (darkest night) to 1 (noon). Nights stay readable. */
export function daylight(phase: number): number {
  const sun = Math.sin((phase - 0.25) * Math.PI * 2);
  return Math.max(0, Math.min(1, (sun + 0.2) / 1.0));
}

export interface AmbienceMix {
  birds: number;
  crickets: number;
  rain: number;
  wind: number;
}

/** How loud each ambient layer should be, from 0 to 1. */
export function ambienceMix(phase: number, weather: Weather): AmbienceMix {
  const light = daylight(phase);
  const raining = weather === 'rain';
  return {
    birds: raining ? 0.1 * light : light * (weather === 'cloudy' ? 0.6 : 1),
    crickets: Math.max(0, 1 - light * 2) * (raining ? 0.3 : 1),
    rain: raining ? 1 : 0,
    wind: weather === 'cloudy' ? 0.6 : raining ? 0.8 : 0.3,
  };
}
