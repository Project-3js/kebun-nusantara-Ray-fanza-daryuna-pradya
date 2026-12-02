/**
 * Hold-to-chop timing. While the chop control is held, the farmer swings the axe again and
 * again; each swing lands one hit at its impact moment, and the tree logic (`chopTree`)
 * applies it. Releasing, walking away or anything else that makes chopping impossible stops
 * at once: a swing that hasn't landed yet does nothing, while hits already landed are kept
 * in the save (they are the tree's chop progress).
 *
 * This is pure timing with no Three.js or DOM, so the rules are easy to test.
 */

/** One swing of the axe, matching the farmer's chop animation. */
export const SWING_SECONDS = 0.7;
/** When the blade meets the trunk, measured from the start of the swing. */
export const IMPACT_SECONDS = 0.62;

export interface ChopHold {
  readonly treeId: string;
  /** Seconds into the current swing, or null before the first swing. */
  readonly t: number | null;
  /** Whether the current swing has already landed its hit. */
  readonly landed: boolean;
  /** Swings started during this hold (0 until the first one). */
  readonly swings: number;
  /** Hits landed during this hold. */
  readonly hits: number;
}

export type StopReason = 'released' | 'ineligible';

export interface HoldStep {
  /** The hold after this frame, or null when chopping stopped. */
  readonly hold: ChopHold | null;
  /** A new swing begins this frame: play the swing animation. */
  readonly swingStarted: boolean;
  /** The blade lands this frame: apply exactly one hit. */
  readonly impact: boolean;
  /** Why chopping stopped this frame, if it did. */
  readonly stopped: StopReason | null;
  /** True when the stop interrupts a swing before it landed (lower the axe, no hit). */
  readonly interrupted: boolean;
}

export function startHold(treeId: string): ChopHold {
  return { treeId, t: null, landed: false, swings: 0, hits: 0 };
}

/**
 * Advances a hold by one frame. `held` is whether the chop control is still pressed;
 * `eligible` whether chopping can go on (tree still standing and in reach, nothing else
 * going on). At most one hit lands per frame, so a long frame can never land two.
 */
export function stepHold(hold: ChopHold, dt: number, held: boolean, eligible: boolean): HoldStep {
  const swinging = hold.t !== null && !hold.landed;
  if (!held || !eligible) {
    return { hold: null, swingStarted: false, impact: false, stopped: held ? 'ineligible' : 'released', interrupted: swinging };
  }
  if (hold.t === null) {
    return { hold: { ...hold, t: 0, landed: false, swings: hold.swings + 1 }, swingStarted: true, impact: false, stopped: null, interrupted: false };
  }
  const t = hold.t + Math.max(0, dt);
  if (!hold.landed && t >= IMPACT_SECONDS) {
    return { hold: { ...hold, t, landed: true, hits: hold.hits + 1 }, swingStarted: false, impact: true, stopped: null, interrupted: false };
  }
  if (hold.landed && t >= SWING_SECONDS) {
    // The next swing follows straight on while the control stays held.
    return { hold: { ...hold, t: 0, landed: false, swings: hold.swings + 1 }, swingStarted: true, impact: false, stopped: null, interrupted: false };
  }
  return { hold: { ...hold, t }, swingStarted: false, impact: false, stopped: null, interrupted: false };
}
