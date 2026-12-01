import { describe, expect, it } from 'vitest';
import { AdaptiveResolution } from '../../src/rendering/adaptiveResolution';

function run(a: AdaptiveResolution, fps: number, seconds: number): number[] {
  const changes: number[] = [];
  for (let t = 0; t < seconds; t += 1 / fps) {
    const r = a.sample(1 / fps);
    if (r !== null) changes.push(r);
  }
  return changes;
}

describe('adaptive resolution', () => {
  it('steps the resolution down while frames are slow, never below the minimum', () => {
    const a = new AdaptiveResolution(0.75, 1.5);
    expect(run(a, 20, 20)).toEqual([1.25, 1, 0.75]);
    expect(a.ratio).toBe(0.75);
  });

  it('steps back up only after sustained smooth frames', () => {
    const a = new AdaptiveResolution(0.75, 1.5, 0.75);
    expect(run(a, 60, 5)).toEqual([]);
    expect(run(a, 60, 30)).toEqual([1, 1.25, 1.5]);
  });

  it('leaves the resolution alone at acceptable frame rates and ignores pauses', () => {
    const a = new AdaptiveResolution(0.75, 1.5);
    expect(run(a, 45, 20)).toEqual([]);
    expect(a.sample(5)).toBeNull();
  });
});
