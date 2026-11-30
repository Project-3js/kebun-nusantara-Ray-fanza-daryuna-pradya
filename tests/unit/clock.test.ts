import { describe, expect, it } from 'vitest';
import { GameClock } from '../../src/core/clock';

describe('GameClock', () => {
  it('follows the device clock forward', () => {
    let t = 1000;
    const clock = new GameClock(() => t);
    expect(clock.now()).toBe(1000);
    t = 5000;
    expect(clock.now()).toBe(5000);
  });

  it('never moves backwards when the device clock is set back', () => {
    let t = 10_000_000;
    const clock = new GameClock(() => t);
    clock.now();
    t = 1_000;
    expect(clock.now()).toBe(10_000_000);
    expect(clock.isDeviceClockBehind()).toBe(true);
    t = 10_000_500;
    expect(clock.now()).toBe(10_000_500);
    expect(clock.isDeviceClockBehind()).toBe(false);
  });

  it('restores the last-seen time from a save without ever lowering it', () => {
    const clock = new GameClock(() => 100, 0);
    clock.restore(5000);
    expect(clock.now()).toBe(5000);
    clock.restore(10);
    expect(clock.lastSeenAt).toBe(5000);
    clock.restore(Number.NaN);
    expect(clock.lastSeenAt).toBe(5000);
  });

  it('ignores a broken time source', () => {
    const clock = new GameClock(() => Number.NaN, 42);
    expect(clock.now()).toBe(42);
  });
});
