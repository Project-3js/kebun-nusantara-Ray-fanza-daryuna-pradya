/**
 * v1.12: making things by hand. Each workshop's recipes are made with a small task the player
 * does with a finger (or the mouse, or keys): pounding rice in a lesung, turning a millstone,
 * grinding sambal on a cobek, keeping the fire right under a pan. Sowing seeds is one too.
 *
 * These are the rules only, as pure functions of time and input, so the screen that draws them
 * and the tests that check them agree. Time is in milliseconds since the task began.
 */

export type CraftKind = 'pound' | 'turn' | 'grind' | 'roast';

/** How well it went: a great job gives one more of what was made. */
export type CraftQuality = 'great' | 'good' | 'rough';

export const GREAT_AT = 0.8;
export const GOOD_AT = 0.5;

export function qualityOf(score: number): CraftQuality {
  return score >= GREAT_AT ? 'great' : score >= GOOD_AT ? 'good' : 'rough';
}

/** Extra pieces made by a great job. */
export const GREAT_BONUS = 1;
/**
 * v1.13: every this-many perfect batches in a row (any recipe, by hand) gives one more on top:
 * a reason to keep each task tidy rather than rush it.
 */
export const STREAK_EVERY = 3;

/** The streak after a batch of this quality, and the extra it earns (0 or 1). */
export function nextStreak(count: number, quality: CraftQuality): { count: number; bonus: number } {
  if (quality !== 'great') return { count: 0, bonus: 0 };
  const next = count + 1;
  return { count: next, bonus: next % STREAK_EVERY === 0 ? 1 : 0 };
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

// ---------------------------------------------------------------- pound: the lesung

/**
 * The pestle (alu) rises and falls on its own; a tap brings it down. A tap while it is high
 * (in the top band) pounds the grain; a tap while it is low misses. A few taps in a row too
 * quickly are ignored, so tapping wildly mostly misses.
 */
export const POUND = { periodMs: 1100, highFrom: 0.78, hitsNeeded: 5, cooldownMs: 220 } as const;

/** How high the pestle is, 0 (down in the lesung) to 1 (at the top). */
export function poundHeight(ms: number): number {
  return 0.5 - 0.5 * Math.cos((2 * Math.PI * Math.max(0, ms)) / POUND.periodMs);
}

export interface PoundState {
  hits: number;
  misses: number;
  lastTapAt: number | null;
}

export const POUND_START: PoundState = { hits: 0, misses: 0, lastTapAt: null };

/** A tap at `ms`: a hit, a miss, or ignored (too soon after the last one, or already done). */
export function poundTap(s: PoundState, ms: number): { state: PoundState; result: 'hit' | 'miss' | 'ignored' } {
  if (poundDone(s) || (s.lastTapAt !== null && ms - s.lastTapAt < POUND.cooldownMs)) return { state: s, result: 'ignored' };
  const hit = poundHeight(ms) >= POUND.highFrom;
  return { state: { hits: s.hits + (hit ? 1 : 0), misses: s.misses + (hit ? 0 : 1), lastTapAt: ms }, result: hit ? 'hit' : 'miss' };
}

export function poundDone(s: PoundState): boolean {
  return s.hits >= POUND.hitsNeeded;
}

export function poundProgress(s: PoundState): number {
  return clamp01(s.hits / POUND.hitsNeeded);
}

/** One miss still makes a great job; five make a rough one. */
export function poundScore(s: PoundState): number {
  return POUND.hitsNeeded / (POUND.hitsNeeded + s.misses * 0.9);
}

// ---------------------------------------------------------------- turn: the millstone

/**
 * The upper millstone is turned by its handle: the finger goes round the stone. Turns count
 * in the direction first taken; going back counts nothing. Turned steadily (neither crawling
 * nor racing, which spills the grain) the turn counts as good.
 */
export const TURN = { turnsNeeded: 3, slowest: 0.3, fastest: 1.6, jumpRad: 1.4 } as const;

export interface TurnState {
  /** Radians turned so far in the chosen direction. */
  turned: number;
  /** Of those, turned at a steady pace. */
  steady: number;
  /** 1 or -1 once a direction is taken. */
  dir: number;
  /** Smoothed pace, in turns a second. */
  pace: number;
  last: { angle: number; ms: number } | null;
}

export const TURN_START: TurnState = { turned: 0, steady: 0, dir: 0, pace: 0, last: null };

const wrap = (a: number): number => {
  let d = a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
};

/** The finger is at `angle` (radians round the stone's middle) at `ms`. */
export function turnMove(s: TurnState, angle: number, ms: number): TurnState {
  if (turnDone(s)) return s;
  if (!s.last) return { ...s, last: { angle, ms } };
  const delta = wrap(angle - s.last.angle);
  const dt = Math.max(1, ms - s.last.ms);
  // A jump (the finger lifted and came down elsewhere, or a very coarse event) counts nothing.
  if (Math.abs(delta) > TURN.jumpRad) return { ...s, last: { angle, ms } };
  const dir = s.dir !== 0 ? s.dir : Math.abs(delta) > 0.05 ? Math.sign(delta) : 0;
  const forward = dir === 0 ? 0 : Math.max(0, delta * dir);
  const speed = Math.abs(delta) / (2 * Math.PI) / (dt / 1000);
  const pace = s.pace === 0 ? speed : s.pace * 0.75 + speed * 0.25;
  const steadyNow = pace >= TURN.slowest && pace <= TURN.fastest;
  return { turned: s.turned + forward, steady: s.steady + (steadyNow ? forward : 0), dir, pace, last: { angle, ms } };
}

/** The finger lifted: the next touch starts afresh (the pace is kept). */
export function turnLift(s: TurnState): TurnState {
  return { ...s, last: null };
}

export function turnDone(s: TurnState): boolean {
  return s.turned >= TURN.turnsNeeded * 2 * Math.PI;
}

export function turnProgress(s: TurnState): number {
  return clamp01(s.turned / (TURN.turnsNeeded * 2 * Math.PI));
}

export function turnScore(s: TurnState): number {
  return s.turned > 0 ? clamp01(s.steady / s.turned) : 0;
}

export function turnPaceLabel(pace: number): 'slow' | 'steady' | 'fast' {
  return pace > TURN.fastest ? 'fast' : pace < TURN.slowest ? 'slow' : 'steady';
}

// ---------------------------------------------------------------- grind: the cobek

/**
 * The ulekan is pushed from one side of the cobek to the other and back. A stroke counts when
 * it reaches the far side; one in an easy rhythm counts as good, one rushed (the chili splashes)
 * or dragged out does not. Keys: left and right, in turn.
 */
export const GRIND = { strokesNeeded: 8, edge: 0.25, quickest: 260, slowest: 1000 } as const;

export interface GrindState {
  strokes: number;
  good: number;
  /** The side the ulekan was last pushed to (-1 left, 1 right, 0 not yet). */
  side: number;
  lastStrokeAt: number | null;
  /** The last stroke's rhythm, for the words under the cobek. */
  last: 'good' | 'rushed' | 'slow' | null;
}

export const GRIND_START: GrindState = { strokes: 0, good: 0, side: 0, lastStrokeAt: null, last: null };

/** The ulekan is at `x` (0 the left rim, 1 the right) at `ms`. */
export function grindMove(s: GrindState, x: number, ms: number): GrindState {
  if (grindDone(s)) return s;
  const side = x <= GRIND.edge ? -1 : x >= 1 - GRIND.edge ? 1 : 0;
  if (side === 0 || side === s.side) return s;
  if (s.side === 0) return { ...s, side, lastStrokeAt: ms };
  const gap = s.lastStrokeAt === null ? GRIND.quickest : ms - s.lastStrokeAt;
  const rhythm = gap < GRIND.quickest ? 'rushed' : gap > GRIND.slowest ? 'slow' : 'good';
  return { strokes: s.strokes + 1, good: s.good + (rhythm === 'good' ? 1 : 0), side, lastStrokeAt: ms, last: rhythm };
}

export function grindDone(s: GrindState): boolean {
  return s.strokes >= GRIND.strokesNeeded;
}

export function grindProgress(s: GrindState): number {
  return clamp01(s.strokes / GRIND.strokesNeeded);
}

export function grindScore(s: GrindState): number {
  return s.strokes > 0 ? s.good / s.strokes : 0;
}

// ---------------------------------------------------------------- roast: the fire

/**
 * Holding fans the fire (the heat rises, a little unevenly); letting go lets it settle. While
 * the heat is in the good band the pan cooks; too hot burns it, which counts against the job.
 */
export const ROAST = { start: 0.25, lowest: 0.45, highest: 0.75, burnAt: 0.93, cookMs: 3600, fall: 0.34 } as const;

export interface RoastState {
  heat: number;
  /** Time cooked in the good band. */
  cooked: number;
  /** Time out of the band since it was first reached, and time burning. */
  off: number;
  burnt: number;
  reached: boolean;
}

export const ROAST_START: RoastState = { heat: ROAST.start, cooked: 0, off: 0, burnt: 0, reached: false };

/** How fast the fanned fire heats at `ms`: it flares and dies down a little. */
export function roastRise(ms: number): number {
  return 0.5 + 0.18 * Math.sin(ms / 640) + 0.08 * Math.sin(ms / 230);
}

export function roastStep(s: RoastState, dtMs: number, holding: boolean, ms: number): RoastState {
  if (roastDone(s)) return s;
  // A long gap (a slow frame) counts a quarter of a second at most.
  const step = Math.min(250, Math.max(0, dtMs));
  const dt = step / 1000;
  const heat = clamp01(s.heat + (holding ? roastRise(ms) : -ROAST.fall) * dt);
  const inBand = heat >= ROAST.lowest && heat <= ROAST.highest;
  const reached = s.reached || inBand;
  return {
    heat,
    cooked: s.cooked + (inBand ? step : 0),
    off: s.off + (reached && !inBand ? step : 0),
    burnt: s.burnt + (heat >= ROAST.burnAt ? step : 0),
    reached,
  };
}

export function roastDone(s: RoastState): boolean {
  return s.cooked >= ROAST.cookMs;
}

export function roastProgress(s: RoastState): number {
  return clamp01(s.cooked / ROAST.cookMs);
}

export function roastScore(s: RoastState): number {
  const total = s.cooked + s.off + s.burnt;
  return total > 0 ? clamp01((s.cooked - s.burnt) / total) : 0;
}

// ---------------------------------------------------------------- sowing a plot

/**
 * Sowing (v1.12): a seed swings back and forth over the row; a press drops it. Three holes,
 * each to be filled in turn. v1.13: slower, and a seed dropped beside its hole is lost (one
 * seed fewer) and the hole must be tried again; the plot is planted only when all three holes
 * are filled, with a head start if no seed, or only one, was lost.
 */
export const SOW = { seeds: 3, periodMs: 2100, holes: [0.2, 0.5, 0.8], halfWidth: 0.12 } as const;

/** Where the swinging seed is, 0 (left end of the row) to 1 (right end). */
export function sowMarker(ms: number): number {
  const phase = (Math.max(0, ms) % SOW.periodMs) / SOW.periodMs;
  return phase < 0.5 ? phase * 2 : 2 - phase * 2;
}

export function sowHole(seed: number): number {
  return SOW.holes[Math.min(SOW.holes.length - 1, Math.max(0, seed))] ?? 0.5;
}

export function sowHit(seed: number, ms: number): boolean {
  return Math.abs(sowMarker(ms) - sowHole(seed)) <= SOW.halfWidth;
}

/** The head start, as a share of the crop's growing time, by the seeds lost on the way (v1.13). */
export function sowHeadStart(misses: number): number {
  return misses <= 0 ? 0.12 : misses === 1 ? 0.05 : 0;
}
