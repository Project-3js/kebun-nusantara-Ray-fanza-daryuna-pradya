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

export interface Direction {
  x: number;
  y: number;
  z: number;
}

export interface SkyBodies {
  /** Unit direction from the viewer to the sun (y < 0: below the horizon). */
  sun: Direction;
  /** Unit direction to the moon, opposite the sun across the sky. */
  moon: Direction;
  /**
   * Where the directional light comes from (not normalised, as the renderer's light offset):
   * the sun by day, the moon by night; through dusk and dawn it swings over the top so
   * shadows never jump.
   */
  light: Direction;
  /** 0 normally, rising to 1 halfway through the dusk or dawn change-over (dim the light). */
  changeover: number;
}

function unit(x: number, y: number, z: number): Direction {
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Sun, moon and light from the time of day alone (the farm clock's phase), so sleeping,
 * reloading and coming back later always show the same sky for the same time. The sun rises
 * in the east (+x) at 06:00, is highest at noon and sets in the west at 18:00; the moon rises
 * in the east at 18:00, is highest at midnight and sets at 06:00. Both arcs lean a little
 * toward +z (south) so the light always comes from one side.
 */
export function skyBodies(phase: number): SkyBodies {
  const a = (phase - 0.25) * Math.PI * 2;
  const up = Math.sin(a);
  const across = Math.cos(a);
  // About an hour and a half of twilight in which the light passes high overhead from one side to the
  // other, so it turns at most a few degrees per game minute.
  const fromSun = smoothstep(-0.42, -0.02, up);
  const changeover = 1 - Math.abs(2 * fromSun - 1);
  const lightX = -across * 40 + (across * 40 - -across * 40) * fromSun;
  return {
    sun: unit(across * 40, up * 46, 18),
    moon: unit(-across * 40, -up * 46, 18),
    light: { x: lightX, y: Math.max(12, Math.abs(up) * 46, 46 * changeover), z: 18 },
    changeover,
  };
}
