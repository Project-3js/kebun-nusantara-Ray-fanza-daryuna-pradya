import { FISH, FISHING, getFish, getFishingSpot, type FishDefinition, type FishWater } from '../config/fishing';
import { DAY_MS } from '../config/environment';
import { dayPhase, seasonAt } from '../environment/environment';
import type { GameState } from '../game/state';
import { t } from '../i18n/i18n';
import { addItems } from '../inventory/inventory';
import type { GameEvent } from '../progression/events';

/** What fishing keeps in the save (v1.10, schema 12). */
export interface FishingState {
  /** How many of each fish the farmer has caught, ever (the Journal's collection). */
  caught: Record<string, number>;
  /** The farm day `bySpot` counts for. */
  day: number;
  /** Fish taken from each spot on that day. */
  bySpot: Record<string, number>;
}

export function createFishingState(): FishingState {
  return { caught: {}, day: -1, bySpot: {} };
}

/** The farm day (it turns at midnight on the farm clock). */
export function fishingDay(t: number): number {
  return Math.floor(t / DAY_MS);
}

/** Daytime for fish: 6:00 to 18:00. */
export function isDaytime(t: number): boolean {
  const p = dayPhase(t);
  return p >= 0.25 && p < 0.75;
}

/** Whether a spot's water is there: the southern kali only runs in the rainy season. */
export function spotHasWater(water: FishWater, t: number): boolean {
  return water !== 'kali-selatan' || seasonAt(t).id === 'rainy';
}

/** The fish that can bite in a water at a moment. */
export function fishFor(water: FishWater, t: number): FishDefinition[] {
  const day = isDaytime(t);
  const season = seasonAt(t).id;
  return FISH.filter((f) => f.waters.includes(water) && (f.hours === 'any' || (f.hours === 'day') === day) && (!f.season || f.season === season));
}

/** One of them, the common ones more often. */
export function pickFish(list: readonly FishDefinition[], rng: () => number): FishDefinition | null {
  const total = list.reduce((n, f) => n + FISHING.rarityWeight[f.rarity], 0);
  if (total <= 0) return null;
  let r = rng() * total;
  for (const f of list) {
    r -= FISHING.rarityWeight[f.rarity];
    if (r < 0) return f;
  }
  return list[list.length - 1] ?? null;
}

/** Fish still to be had at a spot today. */
export function fishLeft(state: GameState, spotId: string, t: number): number {
  const f = state.fishing;
  const taken = f.day === fishingDay(t) ? (f.bySpot[spotId] ?? 0) : 0;
  return Math.max(0, FISHING.perSpotPerDay - taken);
}

/** Seconds from a cast to the bite. */
export function biteDelay(rng: () => number): number {
  const [min, max] = FISHING.biteDelay;
  return min + rng() * (max - min);
}

/** Where the reel's needle is (0 to 1) `seconds` after it starts: across and back again. */
export function needleAt(seconds: number, period: number): number {
  const x = (((seconds / period) % 1) + 1) % 1;
  return x < 0.5 ? x * 2 : 2 - x * 2;
}

/** The green zone on the reel bar for a fish, placed by `rng` so it isn't always in one place. */
export function reelZone(fish: FishDefinition, rng: () => number): { from: number; to: number } {
  const size = FISHING.reel[fish.rarity].zone;
  const from = 0.08 + rng() * (0.84 - size);
  return { from, to: from + size };
}

/** Whether the needle is in the zone `seconds` after it starts. */
export function reelHit(fish: FishDefinition, zone: { from: number; to: number }, seconds: number): boolean {
  const n = needleAt(seconds, FISHING.reel[fish.rarity].period);
  return n >= zone.from && n <= zone.to;
}

export type LandResult = { ok: true; state: GameState; events: GameEvent[]; first: boolean } | { ok: false; message: string };

/** The fish lands in the backpack: counted for the collection and against the spot's day. */
export function landFish(state: GameState, spotId: string, fishId: string, now: number): LandResult {
  const fish = getFish(fishId);
  if (!fish || !getFishingSpot(spotId)) return { ok: false, message: t('Nothing on the line.') };
  const added = addItems(state.backpack, fish.id, 1);
  if (!added.ok) return { ok: false, message: t('Your backpack is full: the fish slipped back into the water.') };
  const day = fishingDay(now);
  const before = state.fishing.day === day ? state.fishing.bySpot : {};
  const first = (state.fishing.caught[fish.id] ?? 0) === 0;
  const fishing: FishingState = {
    caught: { ...state.fishing.caught, [fish.id]: (state.fishing.caught[fish.id] ?? 0) + 1 },
    day,
    bySpot: { ...before, [spotId]: (before[spotId] ?? 0) + 1 },
  };
  return { ok: true, state: { ...state, backpack: added.container, fishing }, events: [{ type: 'fish', fishId: fish.id }], first };
}

/** XP for a catch. */
export function fishXp(fishId: string): number {
  const fish = getFish(fishId);
  return fish ? FISHING.xp[fish.rarity] : 0;
}
