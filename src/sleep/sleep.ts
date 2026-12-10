import { BEDTIME_HOUR, DAY_MS, WAKE_HOUR } from '../config/environment';
import { clockLabel, dayPhase } from '../environment/environment';
import { t } from '../i18n/i18n';

/**
 * Sleeping (v1.1). Sleep is optional and has no energy system: it only moves the farm’s time
 * forward to the next morning. The time is computed exactly in whole milliseconds so the
 * player wakes precisely at the wake hour.
 */

/**
 * How long the morning card stays before the farmer gets up by themself (v1.8: 8 s, was 4 s,
 * now with a bar that shows it). A tap, a click, Enter, Space or E gets up at once.
 */
export const WAKE_CARD_MS = 8000;

/** Keys that get the farmer up from the morning card (v1.8). */
export const WAKE_KEYS: readonly string[] = ['Enter', 'NumpadEnter', 'Space', 'KeyE'];

/** One game minute in real milliseconds (a game day is DAY_MS). */
const GAME_MINUTE_MS = DAY_MS / (24 * 60);

/**
 * Milliseconds until the next wake time. At, or within a game minute of, the wake time it
 * means the following morning, so a sleep always moves time forward and never by zero.
 */
export function msUntilWake(now: number, wakeHour: number = WAKE_HOUR): number {
  if (!Number.isFinite(now)) return DAY_MS;
  const hour = Number.isFinite(wakeHour) ? ((wakeHour % 24) + 24) % 24 : WAKE_HOUR;
  const wakeOffset = Math.round((hour / 24) * DAY_MS);
  const intoDay = ((now % DAY_MS) + DAY_MS) % DAY_MS;
  let delta = (wakeOffset - intoDay + DAY_MS) % DAY_MS;
  if (delta < GAME_MINUTE_MS) delta += DAY_MS;
  return delta;
}

export interface SleepPlan {
  /** Game time now and at waking, as HH:MM. */
  nowLabel: string;
  wakeLabel: string;
  /** Real milliseconds the farm’s clock will move forward. */
  durationMs: number;
  /** The same span in game hours and minutes. */
  gameHours: number;
  gameMinutes: number;
  wakeAt: number;
}

export function sleepPlan(now: number, wakeHour: number = WAKE_HOUR): SleepPlan {
  const durationMs = msUntilWake(now, wakeHour);
  const totalGameMinutes = Math.round(durationMs / GAME_MINUTE_MS);
  return {
    nowLabel: clockLabel(dayPhase(now)),
    wakeLabel: clockLabel(dayPhase(now + durationMs)),
    durationMs,
    gameHours: Math.floor(totalGameMinutes / 60),
    gameMinutes: totalGameMinutes % 60,
    wakeAt: now + durationMs,
  };
}

export type SleepCheck = { ok: true } | { ok: false; reason: string; availableInMs: number };

/** Whether the farmer can go to bed now: from bedtime until the wake hour. */
export function canSleep(now: number, bedtimeHour: number = BEDTIME_HOUR, wakeHour: number = WAKE_HOUR): SleepCheck {
  const hourMs = DAY_MS / 24;
  const intoDay = ((now % DAY_MS) + DAY_MS) % DAY_MS;
  const bed = bedtimeHour * hourMs;
  const wake = wakeHour * hourMs;
  const night = bed > wake ? intoDay >= bed || intoDay < wake : intoDay >= bed && intoDay < wake;
  if (night) return { ok: true };
  const availableInMs = (bed - intoDay + DAY_MS) % DAY_MS;
  const label = `${String(bedtimeHour).padStart(2, '0')}:00`;
  return { ok: false, reason: t("Too early for bed. You can sleep from {label}.", { label }), availableInMs };
}
