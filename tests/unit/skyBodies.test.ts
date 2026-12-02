import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/config/environment';
import { dayPhase, skyBodies } from '../../src/environment/environment';

/** Phase of a clock time, 0 = midnight. */
const at = (h: number, m = 0): number => (h * 60 + m) / (24 * 60);

describe('sun and moon across the sky', () => {
  it('the sun rises in the east at 06:00, is highest at noon and sets in the west at 18:00', () => {
    const rise = skyBodies(at(6)).sun;
    expect(rise.y).toBeCloseTo(0, 6);
    expect(rise.x).toBeGreaterThan(0.8);
    const noon = skyBodies(at(12)).sun;
    expect(noon.y).toBeGreaterThan(0.9);
    const set = skyBodies(at(18)).sun;
    expect(set.y).toBeCloseTo(0, 6);
    expect(set.x).toBeLessThan(-0.8);
    // Up all day, down all night.
    for (let h = 7; h <= 17; h++) expect(skyBodies(at(h)).sun.y).toBeGreaterThan(0);
    for (const h of [19, 22, 0, 3, 5]) expect(skyBodies(at(h)).sun.y).toBeLessThan(0);
  });

  it('the moon rises in the east at dusk, is highest at midnight and sets in the west at dawn', () => {
    const rise = skyBodies(at(18)).moon;
    expect(rise.y).toBeCloseTo(0, 6);
    expect(rise.x).toBeGreaterThan(0.8);
    expect(skyBodies(at(0)).moon.y).toBeGreaterThan(0.9);
    const set = skyBodies(at(6)).moon;
    expect(set.y).toBeCloseTo(0, 6);
    expect(set.x).toBeLessThan(-0.8);
    for (const h of [19, 22, 0, 3, 5]) expect(skyBodies(at(h)).moon.y).toBeGreaterThan(0);
  });

  it('light comes from the sun by day and from the moon by night', () => {
    for (const h of [8, 12, 16]) {
      const b = skyBodies(at(h));
      expect(Math.sign(b.light.x)).toBe(Math.sign(b.sun.x) || Math.sign(b.light.x));
      expect(b.light.y).toBeGreaterThan(0);
    }
    for (const h of [20, 23, 2, 4]) {
      const b = skyBodies(at(h));
      if (Math.abs(b.moon.x) > 0.2) expect(Math.sign(b.light.x)).toBe(Math.sign(b.moon.x));
      expect(b.light.y).toBeGreaterThan(0);
    }
  });

  it('the light never jumps: minute by minute it moves only a little, through dusk and dawn too', () => {
    const angle = (p: number): { x: number; y: number; z: number } => {
      const l = skyBodies(p).light;
      const n = Math.hypot(l.x, l.y, l.z);
      return { x: l.x / n, y: l.y / n, z: l.z / n };
    };
    let prev = angle(0);
    for (let m = 1; m <= 24 * 60; m++) {
      const cur = angle(m / (24 * 60));
      const dot = prev.x * cur.x + prev.y * cur.y + prev.z * cur.z;
      // Under about 3.4 degrees per game minute (one real second).
      expect(Math.acos(Math.min(1, dot))).toBeLessThan(0.06);
      prev = cur;
    }
  });

  it('depends only on the farm clock’s time of day (same time, same sky, any day)', () => {
    const t = 1_700_000_000_000;
    expect(skyBodies(dayPhase(t))).toEqual(skyBodies(dayPhase(t + 5 * DAY_MS)));
  });

  it('dims the light only around the change-over at dusk and dawn', () => {
    expect(skyBodies(at(12)).changeover).toBe(0);
    expect(skyBodies(at(0)).changeover).toBe(0);
    expect(Math.max(...Array.from({ length: 120 }, (_, i) => skyBodies(at(17, 30) + i / 1440).changeover))).toBeGreaterThan(0.9);
  });
});
