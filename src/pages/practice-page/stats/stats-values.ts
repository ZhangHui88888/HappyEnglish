import { PRACTICE_LIMITS } from 'src/constants/practice';

/**
 * Pure values of the statistics view and the review card: the selectable periods, unit
 * conversions and calendar days. A local date (`YYYY-MM-DD`) names a calendar day, so it is
 * turned into UTC midnight and formatted with `timeZone: 'UTC'`; formatting it in the
 * browser's zone would show the previous day west of Greenwich.
 */

/** Periods of the statistics view in days: the shortest, a month and the longest one. */
export const STATS_RANGES: readonly number[] = [
  PRACTICE_LIMITS.statsDays.min,
  30,
  PRACTICE_LIMITS.statsDays.max,
];

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
export const MS_PER_MINUTE = MS_PER_SECOND * SECONDS_PER_MINUTE;
const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface Duration {
  unit: 'seconds' | 'minutes';
  count: number;
}

/** Whole minutes of a duration in milliseconds, rounded to the nearest minute. */
export function minutesOf(activeMs: number): number {
  return Math.round(activeMs / MS_PER_MINUTE);
}

/** A duration for display: whole seconds below one minute, whole minutes from then on. */
export function durationOf(activeMs: number): Duration {
  const seconds = Math.round(activeMs / MS_PER_SECOND);
  return seconds < SECONDS_PER_MINUTE
    ? { unit: 'seconds', count: Math.max(0, seconds) }
    : { unit: 'minutes', count: Math.round(seconds / SECONDS_PER_MINUTE) };
}

/** Share of right answers (0..1); `undefined` when nothing was answered. */
export function accuracyOf(correct: number, wrong: number): number | undefined {
  const answered = correct + wrong;
  return answered > 0 ? correct / answered : undefined;
}

/** UTC midnight of a local date, `undefined` for anything that is not `YYYY-MM-DD`. */
export function utcDay(localDate: string): Date | undefined {
  const match = LOCAL_DATE.exec(localDate);
  if (!match) return undefined;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}
