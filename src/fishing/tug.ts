import { FISHING, type FishRarity } from '../config/fishing';

/**
 * The tug of war with a fish on the line (v1.11). Holding the button reels it in. Every so
 * often the fish thrashes: the rod twitches first (`warn`), then it pulls. Holding against a
 * thrash strains the line until it snaps; letting go eases the line but lets the fish run back
 * a little. The fish is landed when it reaches the landing (distance 0) and gets away if it
 * swims back out past the float (distance 1). Pure: time and dice are passed in.
 */
export interface TugState {
  /** How far out the fish is: 1 at the float, 0 at the landing. */
  distance: number;
  /** How tight the line is: it snaps at 1. */
  tension: number;
  /** In a thrash (including its warning) or calm between thrashes. */
  thrashing: boolean;
  /** Seconds into the current calm or thrash, and seconds left of it. */
  phaseT: number;
  phaseLeft: number;
  /** This thrash's strength, 0.75–1 of the fish's pull. */
  power: number;
  /** Seconds since the strike. */
  time: number;
}

export type TugOutcome = 'landed' | 'snapped' | 'escaped' | null;

/** Longest step taken at once, so a stalled frame can't jump past a thrash. */
const MAX_STEP = 0.1;

function between(rng: () => number, [min, max]: readonly [number, number]): number {
  return min + rng() * (max - min);
}

/** The fish has just been struck: calm for a moment, out near the float. */
export function startTug(rarity: FishRarity, rng: () => number): TugState {
  return { distance: FISHING.tug.start, tension: FISHING.tug.base, thrashing: false, phaseT: 0, phaseLeft: between(rng, FISHING.tug[rarity].calm), power: 1, time: 0 };
}

/** How hard the fish is pulling now (0 calm or still warning, up to 1). */
export function thrashLevel(s: TugState): number {
  if (!s.thrashing) return 0;
  const { warn, ramp } = FISHING.tug;
  return Math.min(1, Math.max(0, (s.phaseT - warn) / ramp)) * s.power;
}

/** The thrash is coming: the rod twitches, but it isn't pulling yet. */
export function isWarning(s: TugState): boolean {
  return s.thrashing && s.phaseT < FISHING.tug.warn;
}

/** Moves the tug on by `dt` seconds with the button held or not. */
export function stepTug(s: TugState, rarity: FishRarity, dt: number, holding: boolean, rng: () => number): { state: TugState; outcome: TugOutcome } {
  let state = s;
  let left = Math.max(0, dt);
  while (left > 0) {
    const step = Math.min(MAX_STEP, left);
    left -= step;
    const r = stepOnce(state, rarity, step, holding, rng);
    state = r.state;
    if (r.outcome) return r;
  }
  return { state, outcome: null };
}

function stepOnce(s: TugState, rarity: FishRarity, dt: number, holding: boolean, rng: () => number): { state: TugState; outcome: TugOutcome } {
  const p = FISHING.tug[rarity];
  const n: TugState = { ...s, time: s.time + dt, phaseT: s.phaseT + dt, phaseLeft: s.phaseLeft - dt };
  if (n.phaseLeft <= 0) {
    n.thrashing = !n.thrashing;
    n.phaseT = 0;
    // A thrash lasts its burst after the warning.
    n.phaseLeft = n.thrashing ? FISHING.tug.warn + between(rng, p.burst) : between(rng, p.calm);
    n.power = n.thrashing ? 0.75 + 0.25 * rng() : 1;
  }
  const thrash = thrashLevel(n);
  if (holding) {
    n.distance -= p.reel * (1 - 0.85 * thrash) * dt;
    // Against a thrash the line strains; with a calm fish it settles to an easy tightness.
    if (thrash > 0) n.tension += p.pull * thrash * dt;
    else n.tension += (FISHING.tug.base - n.tension) * Math.min(1, dt);
  } else {
    n.tension -= p.slack * dt;
    n.distance += (p.drift + (p.run - p.drift) * thrash) * dt;
  }
  n.tension = Math.max(0, n.tension);
  if (n.distance <= 0) return { state: { ...n, distance: 0 }, outcome: 'landed' };
  if (n.tension >= 1) return { state: { ...n, tension: 1 }, outcome: 'snapped' };
  if (n.distance >= 1) return { state: { ...n, distance: 1 }, outcome: 'escaped' };
  return { state: n, outcome: null };
}
