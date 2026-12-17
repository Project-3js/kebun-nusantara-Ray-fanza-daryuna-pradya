import { FISHING, type FishDefinition, type FishingSpot } from '../config/fishing';
import { biteDelay, fishFor, pickFish } from './fishing';
import { startTug, stepTug, type TugState } from './tug';

/**
 * wait: the float is out; bite: it bobs, strike now; fight: the tug of war (v1.11); landed: the
 * fish is out of the water and shown, to keep or let go.
 */
export type FishingPhase = 'wait' | 'bite' | 'fight' | 'landed';

export interface FishingRun {
  spot: FishingSpot;
  phase: FishingPhase;
  /** Play time (seconds) the wait or the bite ends at. */
  until: number;
  /** The fish on the line, once one bites. */
  fish: FishDefinition | null;
  /** The tug, while fighting. */
  tug: TugState | null;
}

/** What happened on a tick of the clock. */
export type FishingTick = 'bite' | 'late' | 'landed' | 'snapped' | 'escaped' | null;
/** What a press of the action button did. */
export type FishingPress = 'reeled-in' | 'strike';

/**
 * One fishing session at a spot (v1.10, the tug v1.11): cast and wait, a bite to strike within
 * a moment, then the tug, held and let go until the fish is at the landing. Pure (the clock, the
 * button and the dice are passed in), so it is tested without a game.
 */
export class FishingController {
  run: FishingRun | null = null;
  private readonly rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  start(spot: FishingSpot, elapsed: number): void {
    this.run = { spot, phase: 'wait', until: elapsed + biteDelay(this.rng), fish: null, tug: null };
  }

  stop(): void {
    this.run = null;
  }

  /**
   * Moves the session on by `dt` seconds of play (`elapsed` is play time, `t` the farm clock):
   * a bite when the wait is over, a late strike lets the fish go, and the tug goes on with the
   * button `holding` or not.
   */
  tick(elapsed: number, dt: number, holding: boolean, t: number): FishingTick {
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
    if (run.phase === 'fight' && run.tug && run.fish) {
      const r = stepTug(run.tug, run.fish.rarity, dt, holding, this.rng);
      run.tug = r.state;
      if (r.outcome === 'landed') {
        run.phase = 'landed';
        return 'landed';
      }
      if (r.outcome) {
        this.run = null;
        return r.outcome;
      }
    }
    return null;
  }

  /** The action button: reel in while waiting, strike on a bite. The tug is held, not pressed. */
  press(): FishingPress | null {
    const run = this.run;
    if (!run) return null;
    if (run.phase === 'wait') {
      this.run = null;
      return 'reeled-in';
    }
    if (run.phase === 'bite' && run.fish) {
      run.phase = 'fight';
      run.tug = startTug(run.fish.rarity, this.rng);
      return 'strike';
    }
    return null;
  }
}
