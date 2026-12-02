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
  /**
   * How far this farm’s time runs ahead of the device clock (v1.1). It only ever grows,
   * when the player sleeps, and is saved with the farm.
   */
  private offset = 0;

  constructor(source: TimeSource = () => Date.now(), lastSeenAt = 0) {
    this.source = source;
    this.lastSeen = Number.isFinite(lastSeenAt) ? lastSeenAt : 0;
  }

  now(): number {
    const t = this.source() + this.offset;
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

  get offsetMs(): number {
    return this.offset;
  }

  /**
   * Starts timing a farm: its saved offset, and never earlier than the moment it was last
   * seen. Each farm has its own time; switching farms re-bases the clock.
   */
  useFarm(offsetMs: number, lastSeenAt: number): void {
    this.offset = Number.isFinite(offsetMs) && offsetMs > 0 ? offsetMs : 0;
    this.lastSeen = 0;
    this.restore(lastSeenAt);
  }

  /** Moves game time forward, for example when sleeping. Never backwards. Returns the new time. */
  advance(ms: number): number {
    if (Number.isFinite(ms) && ms > 0) this.offset += ms;
    return this.now();
  }

  /** True when the device clock reads earlier than time the game has already seen. */
  isDeviceClockBehind(toleranceMs = 60_000): boolean {
    return this.source() + this.offset < this.lastSeen - toleranceMs;
  }
}
