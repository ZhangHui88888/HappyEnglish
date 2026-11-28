/**
 * Calendar-date helpers for the practice suite. A "local date" is the learner's calendar day
 * as `YYYY-MM-DD`; arithmetic is done on calendar days, never on timestamps, so daylight
 * saving changes cannot shift a result.
 */

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

const pad = (value: number, length: number): string => String(value).padStart(length, '0');

const formatDate = (year: number, month: number, day: number): string =>
  `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;

/** UTC midnight of a calendar day; rejects anything that is not a real `YYYY-MM-DD` date. */
function toDayStamp(localDate: string): number {
  const match = LOCAL_DATE.exec(localDate);
  const date = new Date(0);
  if (match) date.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // The round trip fails for days that do not exist, such as 02-30.
  const valid =
    match !== null &&
    formatDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()) === localDate;
  if (!valid) throw new RangeError(`Invalid local date: ${localDate}`);
  return date.getTime();
}

/** The calendar day of `date` (default: now) in the browser's time zone. */
export function toLocalDate(date: Date = new Date()): string {
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid date');
  return formatDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** `localDate` moved by a whole number of days (negative = earlier). */
export function addDays(localDate: string, days: number): string {
  if (!Number.isFinite(days)) throw new RangeError(`Invalid day count: ${days}`);
  const date = new Date(toDayStamp(localDate) + Math.trunc(days) * MS_PER_DAY);
  return formatDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** Whole days from `from` to `to`; negative when `to` is the earlier day. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toDayStamp(to) - toDayStamp(from)) / MS_PER_DAY);
}
