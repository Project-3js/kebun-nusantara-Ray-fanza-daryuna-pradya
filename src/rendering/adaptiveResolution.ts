/**
 * Keeps the frame rate playable on slower devices by lowering the render resolution in
 * steps, and raises it again after a sustained period of smooth frames. Used only when
 * graphics quality is set to Auto.
 */
export class AdaptiveResolution {
  private frames = 0;
  private time = 0;
  private goodWindows = 0;
  ratio: number;
  readonly min: number;
  readonly max: number;

  constructor(min: number, max: number, start = max) {
    this.min = min;
    this.max = max;
    this.ratio = start;
  }

  /** Feed each frame’s real duration; returns a new pixel ratio when it should change. */
  sample(dtSeconds: number): number | null {
    // Ignore pauses such as a hidden tab; they say nothing about rendering speed.
    if (!(dtSeconds > 0) || dtSeconds > 0.5) return null;
    this.frames += 1;
    this.time += dtSeconds;
    if (this.time < 2) return null;
    const fps = this.frames / this.time;
    this.frames = 0;
    this.time = 0;
    if (fps < 30) {
      this.goodWindows = 0;
      if (this.ratio > this.min) {
        this.ratio = Math.max(this.min, Math.round((this.ratio - 0.25) * 100) / 100);
        return this.ratio;
      }
      return null;
    }
    if (fps > 55) {
      this.goodWindows += 1;
      if (this.goodWindows >= 3 && this.ratio < this.max) {
        this.goodWindows = 0;
        this.ratio = Math.min(this.max, Math.round((this.ratio + 0.25) * 100) / 100);
        return this.ratio;
      }
      return null;
    }
    this.goodWindows = 0;
    return null;
  }
}

/** Stops the per-frame matrix update for an object that never moves. */
export function freeze(object: { matrixAutoUpdate: boolean; updateMatrix(): void }): void {
  object.updateMatrix();
  object.matrixAutoUpdate = false;
}
