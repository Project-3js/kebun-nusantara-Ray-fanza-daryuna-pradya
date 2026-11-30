export type TimeSource = () => number;

/**
 * Wall-clock time for gameplay. All growth and offline progression is derived from
 * persisted timestamps compared against this clock, never from running timers.
 *
 * The clock never moves backwards: if the device clock is set back, game time holds at
 * the latest time already seen until the real clock catches up. Progress can pause but
 * can never become negative or undo itself.
 */
export class GameClock {
  private lastSeen: number;
  private readonly source: TimeSource;

  constructor(source: TimeSource = () => Date.now(), lastSeenAt = 0) {
    this.source = source;
    this.lastSeen = Number.isFinite(lastSeenAt) ? lastSeenAt : 0;
  }

  now(): number {
    const t = this.source();
    if (Number.isFinite(t) && t > this.lastSeen) this.lastSeen = t;
    return this.lastSeen;
  }

  get lastSeenAt(): number {
    return this.lastSeen;
  }

  /** Raises the floor to a timestamp loaded from a save. Never lowers it. */
  restore(lastSeenAt: number): void {
    if (Number.isFinite(lastSeenAt) && lastSeenAt > this.lastSeen) this.lastSeen = lastSeenAt;
  }

  /** True when the device clock reads earlier than time the game has already seen. */
  isDeviceClockBehind(toleranceMs = 60_000): boolean {
    return this.source() < this.lastSeen - toleranceMs;
  }
}
