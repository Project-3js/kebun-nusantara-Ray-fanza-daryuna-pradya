import { FISHING, type FishDefinition, type FishingSpot } from '../config/fishing';
import { biteDelay, fishFor, pickFish, reelHit, reelZone } from './fishing';

export type FishingPhase = 'wait' | 'bite' | 'reel';

export interface FishingRun {
  spot: FishingSpot;
  phase: FishingPhase;
  /** Play time (seconds) the wait or the bite ends at. */
  until: number;
  /** The fish on the line, once one bites. */
  fish: FishDefinition | null;
  zone: { from: number; to: number } | null;
  /** Real time (ms) the reel's needle set off: the bar on the screen moves in real time too. */
  reelStart: number;
}

/** What happened on a tick of the clock. */
export type FishingTick = 'bite' | 'late' | 'escaped' | null;
/** What a press of the action button did. */
export type FishingPress = 'reeled-in' | 'strike' | 'caught' | 'missed';

/**
 * One fishing session at a spot (v1.10): cast and wait, a bite to strike within a moment, then
 * the reel, where the needle must be stopped in the green zone. Pure (the clock and the dice are
 * passed in), so it is tested without a game.
 */
export class FishingController {
  run: FishingRun | null = null;
  private readonly rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  start(spot: FishingSpot, elapsed: number): void {
    this.run = { spot, phase: 'wait', until: elapsed + biteDelay(this.rng), fish: null, zone: null, reelStart: 0 };
  }

  stop(): void {
    this.run = null;
  }

  /** Moves the session on: a bite when the wait is over; a late strike lets the fish go. */
  tick(elapsed: number, nowMs: number, t: number): FishingTick {
    const run = this.run;
    if (!run) return null;
    if (run.phase === 'wait' && elapsed >= run.until) {
      const fish = pickFish(fishFor(run.spot.water, t), this.rng);
      if (!fish) {
        run.until = elapsed + biteDelay(this.rng);
        return null;
      }
      run.phase = 'bite';
      run.fish = fish;
      run.until = elapsed + FISHING.strikeWindow;
      return 'bite';
    }
    if (run.phase === 'bite' && elapsed >= run.until) {
      // Too slow: the fish takes the bait and goes. The line is cast again.
      run.phase = 'wait';
      run.fish = null;
      run.until = elapsed + biteDelay(this.rng);
      return 'late';
    }
    if (run.phase === 'reel' && nowMs - run.reelStart > FISHING.reelTime * 1000) {
      this.run = null;
      return 'escaped';
    }
    return null;
  }

  /** The action button: reel in while waiting, strike on a bite, stop the needle while reeling. */
  press(nowMs: number): FishingPress | null {
    const run = this.run;
    if (!run) return null;
    if (run.phase === 'wait') {
      this.run = null;
      return 'reeled-in';
    }
    if (run.phase === 'bite') {
      run.phase = 'reel';
      run.zone = reelZone(run.fish!, this.rng);
      run.reelStart = nowMs;
      return 'strike';
    }
    const hit = reelHit(run.fish!, run.zone!, (nowMs - run.reelStart) / 1000);
    if (!hit) this.run = null;
    return hit ? 'caught' : 'missed';
  }
}
