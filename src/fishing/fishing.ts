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

export type CatchResult = { ok: true; state: GameState; events: GameEvent[]; first: boolean } | { ok: false; message: string };

/**
 * A fish is landed (v1.11): it counts for the Journal's collection, against the spot for the
 * day, and for XP and quests, whether it is then kept or let go.
 */
export function recordCatch(state: GameState, spotId: string, fishId: string, now: number): CatchResult {
  const fish = getFish(fishId);
  if (!fish || !getFishingSpot(spotId)) return { ok: false, message: t('Nothing on the line.') };
  const day = fishingDay(now);
  const before = state.fishing.day === day ? state.fishing.bySpot : {};
  const first = (state.fishing.caught[fish.id] ?? 0) === 0;
  const fishing: FishingState = {
    caught: { ...state.fishing.caught, [fish.id]: (state.fishing.caught[fish.id] ?? 0) + 1 },
    day,
    bySpot: { ...before, [spotId]: (before[spotId] ?? 0) + 1 },
  };
  return { ok: true, state: { ...state, fishing }, events: [{ type: 'fish', fishId: fish.id }], first };
}

/** Whether a caught fish fits in the backpack. */
export function canKeepFish(state: GameState, fishId: string): boolean {
  return getFish(fishId) !== undefined && addItems(state.backpack, fishId, 1).ok;
}

/** The landed fish goes in the backpack. */
export function keepFish(state: GameState, fishId: string): { ok: true; state: GameState } | { ok: false; message: string } {
  if (!getFish(fishId)) return { ok: false, message: t('Nothing on the line.') };
  const added = addItems(state.backpack, fishId, 1);
  if (!added.ok) return { ok: false, message: t('Your backpack is full.') };
  return { ok: true, state: { ...state, backpack: added.container } };
}

/** XP for a catch. */
export function fishXp(fishId: string): number {
  const fish = getFish(fishId);
  return fish ? FISHING.xp[fish.rarity] : 0;
}
