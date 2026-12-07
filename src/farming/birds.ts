import { getCrop } from '../config/crops';
import { slotFor } from '../config/gameConfig';
import { growthProgress } from './growth';
import { MAX_PECKED, isReady, type Plot } from './farming';

/**
 * Birds at the sawah (v1.7). Flocks of bondol (munias) come down on rice that is ripening,
 * only in daylight, never in the rain, and only while the game is being played. A flock that is
 * left alone for half a minute eats some of the grain (`pecked` on the paddy, at most twice,
 * and a harvest never drops below one sack). The farmer chases it off by walking up to the
 * paddy, or from anywhere by pulling the tali kaleng (the rope of rattling cans across the
 * paddies); a field worker at work in the lowland shoos it off too.
 *
 * Nothing here is saved but `pecked`: flocks come and go with play.
 */
export const BIRDS = {
  /** How often (seconds of play) a flock may come… */
  rollEverySec: 20,
  /** …and how likely it is each time. */
  chance: 0.35,
  /** No new flock for this long after one has gone. */
  cooldownSec: 60,
  /** A flock left alone eats after this long. */
  staySec: 30,
  /** Walking this close to the paddy chases it off. */
  chaseRadius: 2.6,
  /** Flocks keep away from paddies the farmer is this close to. */
  shyRadius: 4,
  /** A field worker at work shoos a flock off after this long. */
  workerShooSec: 4,
  /** Daylight hours. */
  dayFrom: 6,
  dayTo: 18,
  /** Rice this far grown (or ripe) draws them. */
  ripeFrom: 0.75,
  /** Seconds a flock takes to come down, and to fly off. */
  landSec: 1.6,
  leaveSec: 2.2,
} as const;

export type FlockPhase = 'landing' | 'feeding' | 'leaving';

export interface Flock {
  plotId: string;
  phase: FlockPhase;
  /** Seconds since the flock arrived (landing and feeding), or since it took off. */
  t: number;
  /** Why it left: chased off (and by what), or after eating. */
  leftBecause: 'farmer' | 'rope' | 'worker' | 'ate' | 'gone' | null;
}

export interface BirdState {
  /** Seconds of play until the next chance of a flock. */
  nextRoll: number;
  /** Seconds of play until a flock may come again. */
  cooldown: number;
  flock: Flock | null;
}

export type BirdEvent =
  | { type: 'arrive'; plotId: string }
  | { type: 'chased'; plotId: string; by: 'farmer' | 'rope' | 'worker' }
  | { type: 'ate'; plotId: string };

export interface BirdContext {
  /** The farm clock (ms), for the rice's growth. */
  now: number;
  /** The hour of the day, 0–24. */
  hour: number;
  raining: boolean;
  plots: readonly Plot[];
  farmer: { x: number; z: number };
  /** A field worker is at work in the lowland's plots now. */
  workerInField: boolean;
  /** The farmer pulled the tali kaleng this frame. */
  pulled: boolean;
  /** 0–1. */
  random: () => number;
}

export function createBirdState(): BirdState {
  return { nextRoll: BIRDS.rollEverySec, cooldown: 0, flock: null };
}

/** Paddies whose rice draws birds now: ripening or ripe, and not eaten from twice already. */
export function birdTargets(plots: readonly Plot[], now: number): string[] {
  const out: string[] = [];
  for (const p of plots) {
    const s = p.state;
    if (s.kind !== 'planted' || slotFor(p.id)?.type !== 'paddy') continue;
    const crop = getCrop(s.cropId);
    if (!crop || (s.pecked ?? 0) >= MAX_PECKED) continue;
    if (isReady(p, now) || growthProgress(s.plantedAt, crop.growthDurationSec, now) >= BIRDS.ripeFrom) out.push(p.id);
  }
  return out;
}

const isDay = (hour: number): boolean => hour >= BIRDS.dayFrom && hour < BIRDS.dayTo;

function distanceTo(plotId: string, p: { x: number; z: number }): number {
  const slot = slotFor(plotId);
  return slot ? Math.hypot(slot.x - p.x, slot.z - p.z) : Infinity;
}

/**
 * Moves the birds on by `dt` seconds of play. Returns what happened, for the game to show (and
 * for 'ate', to add to the paddy's `pecked`).
 */
export function stepBirds(state: BirdState, dt: number, ctx: BirdContext): BirdEvent[] {
  const events: BirdEvent[] = [];
  const f = state.flock;
  if (f) {
    f.t += dt;
    if (f.phase === 'leaving') {
      if (f.t >= BIRDS.leaveSec) {
        state.flock = null;
        state.cooldown = BIRDS.cooldownSec;
      }
      return events;
    }
    if (f.phase === 'landing' && f.t >= BIRDS.landSec) f.phase = 'feeding';
    const leave = (because: NonNullable<Flock['leftBecause']>): void => {
      f.phase = 'leaving';
      f.t = 0;
      f.leftBecause = because;
    };
    if (ctx.pulled) {
      leave('rope');
      events.push({ type: 'chased', plotId: f.plotId, by: 'rope' });
    } else if (distanceTo(f.plotId, ctx.farmer) < BIRDS.chaseRadius) {
      leave('farmer');
      events.push({ type: 'chased', plotId: f.plotId, by: 'farmer' });
    } else if (ctx.workerInField && f.t >= BIRDS.workerShooSec) {
      leave('worker');
      events.push({ type: 'chased', plotId: f.plotId, by: 'worker' });
    } else if (!birdTargets(ctx.plots, ctx.now).includes(f.plotId) || !isDay(ctx.hour) || ctx.raining) {
      // Harvested, eaten from twice already, nightfall or a shower: off they go, having eaten nothing.
      leave('gone');
    } else if (f.t >= BIRDS.staySec) {
      leave('ate');
      events.push({ type: 'ate', plotId: f.plotId });
    }
    return events;
  }
  state.cooldown = Math.max(0, state.cooldown - dt);
  state.nextRoll -= dt;
  if (state.nextRoll > 0) return events;
  state.nextRoll = BIRDS.rollEverySec;
  if (state.cooldown > 0 || !isDay(ctx.hour) || ctx.raining) return events;
  const targets = birdTargets(ctx.plots, ctx.now).filter((id) => distanceTo(id, ctx.farmer) >= BIRDS.shyRadius);
  if (targets.length === 0 || ctx.random() >= BIRDS.chance) return events;
  const plotId = targets[Math.min(targets.length - 1, Math.floor(ctx.random() * targets.length))]!;
  state.flock = { plotId, phase: 'landing', t: 0, leftBecause: null };
  events.push({ type: 'arrive', plotId });
  return events;
}

/** One more time eaten from (at most MAX_PECKED); anything else is left as it is. */
export function peckPlot(plot: Plot): Plot {
  const s = plot.state;
  if (s.kind !== 'planted') return plot;
  return { id: plot.id, state: { ...s, pecked: Math.min(MAX_PECKED, (s.pecked ?? 0) + 1) } };
}
