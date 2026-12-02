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

describe('farm clock offset (v1.1)', () => {
  it('advances game time forward only, and keeps it monotonic', () => {
    let device = 1_000_000;
    const clock = new GameClock(() => device);
    expect(clock.now()).toBe(1_000_000);
    expect(clock.advance(5_000)).toBe(1_005_000);
    expect(clock.offsetMs).toBe(5_000);
    clock.advance(-10_000);
    clock.advance(Number.NaN);
    expect(clock.offsetMs).toBe(5_000);
    device += 1_000;
    expect(clock.now()).toBe(1_006_000);
  });

  it('gives each farm its own time: switching farms re-bases the clock', () => {
    const device = 1_000_000;
    const clock = new GameClock(() => device);
    clock.useFarm(3_600_000, 900_000);
    expect(clock.now()).toBe(4_600_000);
    // A brand-new farm runs on the device clock again.
    clock.useFarm(0, 0);
    expect(clock.now()).toBe(1_000_000);
    // A farm last seen later than its clock reads holds at that moment (never goes back).
    clock.useFarm(0, 2_000_000);
    expect(clock.now()).toBe(2_000_000);
  });

  it('judges a device clock that is behind using the farm’s time', () => {
    const clock = new GameClock(() => 1_000_000);
    clock.useFarm(10_000, 1_010_000);
    expect(clock.isDeviceClockBehind()).toBe(false);
    clock.useFarm(0, 1_500_000);
    expect(clock.isDeviceClockBehind()).toBe(true);
  });
});
