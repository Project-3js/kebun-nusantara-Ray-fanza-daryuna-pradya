import { describe, expect, it } from 'vitest';
import {
  GRIND,
  GRIND_START,
  POUND,
  POUND_START,
  ROAST,
  ROAST_START,
  SOW,
  TURN,
  TURN_START,
  grindDone,
  grindMove,
  grindScore,
  poundDone,
  poundHeight,
  poundScore,
  poundTap,
  qualityOf,
  roastDone,
  roastScore,
  roastStep,
  sowHeadStart,
  sowHit,
  sowHole,
  sowMarker,
  turnDone,
  turnLift,
  turnMove,
  turnScore,
} from '../../src/crafting/minigames';
import { RECIPES } from '../../src/config/production';

/** v1.12: the hand tasks' rules, by time and input alone. */

const TOP = POUND.periodMs / 2; // the pestle is at the top half-way through each swing
const BOTTOM = 0;

describe('quality', () => {
  it('great from 0.8, good from 0.5, rough below', () => {
    expect([qualityOf(1), qualityOf(0.8), qualityOf(0.79), qualityOf(0.5), qualityOf(0.49), qualityOf(0)]).toEqual(['great', 'great', 'good', 'good', 'rough', 'rough']);
  });

  it('every recipe has a hand task, and each workshop has more than one kind', () => {
    expect(RECIPES.every((r) => ['pound', 'turn', 'grind', 'roast'].includes(r.craft))).toBe(true);
    for (const b of ['corn-mill', 'sambal-kitchen', 'tea-house', 'spice-shed', 'fruit-kitchen']) {
      expect(new Set(RECIPES.filter((r) => r.buildingId === b).map((r) => r.craft)).size, b).toBeGreaterThan(1);
    }
    expect(RECIPES.find((r) => r.id === 'rice-grain')!.craft).toBe('pound');
    expect(RECIPES.find((r) => r.id === 'corn-flour')!.craft).toBe('turn');
    expect(RECIPES.find((r) => r.id === 'sambal')!.craft).toBe('grind');
  });
});

describe('pound (the lesung)', () => {
  it('the pestle rises and falls', () => {
    expect(poundHeight(BOTTOM)).toBeCloseTo(0);
    expect(poundHeight(TOP)).toBeCloseTo(1);
    expect(poundHeight(POUND.periodMs)).toBeCloseTo(0);
  });

  it('taps at the top pound the grain; five in a row is a great job', () => {
    let s = POUND_START;
    for (let i = 0; i < POUND.hitsNeeded; i += 1) {
      const r = poundTap(s, TOP + i * POUND.periodMs);
      expect(r.result).toBe('hit');
      s = r.state;
    }
    expect(poundDone(s)).toBe(true);
    expect(poundScore(s)).toBe(1);
    expect(qualityOf(poundScore(s))).toBe('great');
    // Done: more taps change nothing.
    expect(poundTap(s, TOP + 99 * POUND.periodMs).result).toBe('ignored');
  });

  it('taps at the bottom miss; one miss is still great, a handful make it rough', () => {
    let s = poundTap(POUND_START, BOTTOM + 1).state;
    expect(s.misses).toBe(1);
    for (let i = 1; i <= POUND.hitsNeeded; i += 1) s = poundTap(s, TOP + i * POUND.periodMs).state;
    expect(qualityOf(poundScore(s))).toBe('great');
    let wild = POUND_START;
    for (let i = 0; i < 6; i += 1) wild = poundTap(wild, BOTTOM + i * POUND.periodMs + 1).state;
    for (let i = 0; i < POUND.hitsNeeded; i += 1) wild = poundTap(wild, TOP + (10 + i) * POUND.periodMs).state;
    expect(qualityOf(poundScore(wild))).toBe('rough');
  });

  it('a tap right after another is ignored, so hammering wildly does not help', () => {
    const first = poundTap(POUND_START, TOP);
    expect(poundTap(first.state, TOP + POUND.cooldownMs - 1).result).toBe('ignored');
    expect(poundTap(first.state, TOP + POUND.cooldownMs + 1).result).not.toBe('ignored');
  });
});

/** Goes round `turns` times, a step of 15° every `stepMs`. */
function goRound(turns: number, stepMs: number, dir = 1, from = TURN_START, t0 = 0): { s: typeof TURN_START; t: number } {
  let s = from;
  let t = t0;
  const steps = Math.round(turns * 24);
  for (let i = 0; i <= steps; i += 1) {
    const a = (dir * 2 * Math.PI * i) / 24;
    s = turnMove(s, Math.atan2(Math.sin(a), Math.cos(a)), t);
    t += stepMs;
  }
  return { s, t };
}

describe('turn (the millstone)', () => {
  it('three steady turns finish it, in either direction, as a great job', () => {
    for (const dir of [1, -1]) {
      const { s } = goRound(3, 100, dir); // 0.42 turns a second
      expect(turnDone(s)).toBe(true);
      expect(turnScore(s)).toBeCloseTo(1);
    }
  });

  it('racing round spills the flour: a rough job', () => {
    const { s } = goRound(3, 15, 1); // 2.8 turns a second
    expect(turnDone(s)).toBe(true);
    expect(qualityOf(turnScore(s))).toBe('rough');
  });

  it('going back counts nothing, and a lifted finger starts afresh without a jump', () => {
    const half = goRound(1, 100, 1).s;
    const back = goRound(0.5, 100, -1, turnLift(half), 10_000).s;
    expect(back.turned).toBeCloseTo(half.turned);
    // Coming down on the other side of the stone is not counted as a turn.
    const lifted = turnLift(half);
    const landed = turnMove(lifted, Math.PI, 20_000);
    expect(landed.turned).toBe(half.turned);
  });

  it('a pace inside the band is steady', () => {
    expect(TURN.slowest).toBeLessThan(TURN.fastest);
  });
});

describe('grind (the cobek)', () => {
  const stroke = (s: typeof GRIND_START, n: number, gap: number): typeof GRIND_START => {
    let out = s;
    let t = 0;
    for (let i = 0; i <= n; i += 1) {
      out = grindMove(out, i % 2 === 0 ? 0 : 1, t);
      t += gap;
    }
    return out;
  };

  it('eight strokes side to side in an easy rhythm: great', () => {
    const s = stroke(GRIND_START, GRIND.strokesNeeded, 500);
    expect(grindDone(s)).toBe(true);
    expect(grindScore(s)).toBe(1);
  });

  it('rushed strokes splash, dragged ones are slow; neither counts as good', () => {
    expect(qualityOf(grindScore(stroke(GRIND_START, GRIND.strokesNeeded, 120)))).toBe('rough');
    expect(qualityOf(grindScore(stroke(GRIND_START, GRIND.strokesNeeded, 1600)))).toBe('rough');
    expect(stroke(GRIND_START, 2, 120).last).toBe('rushed');
  });

  it('only reaching the far side counts: wiggling in the middle does nothing', () => {
    let s = grindMove(GRIND_START, 0, 0);
    s = grindMove(s, 0.5, 400);
    s = grindMove(s, 0.6, 800);
    expect(s.strokes).toBe(0);
    s = grindMove(s, 1, 1000);
    expect(s.strokes).toBe(1);
  });
});

describe('roast (the fire)', () => {
  const run = (hold: (heat: number) => boolean, ms: number): typeof ROAST_START => {
    let s = ROAST_START;
    for (let t = 0; t < ms && !roastDone(s); t += 16) s = roastStep(s, 16, hold(s.heat), t);
    return s;
  };

  it('fanning while low and resting while high keeps it in the band: great', () => {
    const s = run((h) => h < (ROAST.lowest + ROAST.highest) / 2, 20_000);
    expect(roastDone(s)).toBe(true);
    expect(qualityOf(roastScore(s))).toBe('great');
  });

  it('fanning all the time burns it: rough, and never in the band long enough', () => {
    const s = run(() => true, 8_000);
    expect(s.burnt).toBeGreaterThan(0);
    expect(qualityOf(roastScore(s))).toBe('rough');
  });

  it('never fanning never cooks', () => {
    const s = run(() => false, 5_000);
    expect(s.cooked).toBe(0);
    expect(roastDone(s)).toBe(false);
  });

  it('a slow frame counts a quarter of a second at most', () => {
    const s = roastStep({ ...ROAST_START, heat: 0.6 }, 5_000, false, 0);
    expect(s.cooked).toBe(250);
  });
});

describe('sowing', () => {
  it('the seed swings from one end of the row to the other and back', () => {
    expect(sowMarker(0)).toBe(0);
    expect(sowMarker(SOW.periodMs / 2)).toBeCloseTo(1);
    expect(sowMarker(SOW.periodMs)).toBeCloseTo(0);
  });

  it('a press while the seed is over its hole drops it in', () => {
    for (let seed = 0; seed < SOW.seeds; seed += 1) {
      const at = (sowHole(seed) * SOW.periodMs) / 2; // on the way out, over the hole
      expect(sowHit(seed, at), `seed ${seed}`).toBe(true);
      expect(sowHit(seed, at + SOW.periodMs * 0.4), `seed ${seed} late`).toBe(false);
    }
  });

  it('no seed lost gives the biggest head start; one lost a small one; more, none (v1.13)', () => {
    expect(sowHeadStart(0)).toBeGreaterThan(sowHeadStart(1));
    expect(sowHeadStart(1)).toBeGreaterThan(0);
    expect(sowHeadStart(2)).toBe(0);
    expect(sowHeadStart(5)).toBe(0);
  });

  it('swings slowly enough to aim: over two seconds there and back (v1.13)', () => {
    expect(SOW.periodMs).toBeGreaterThanOrEqual(2000);
  });
});
