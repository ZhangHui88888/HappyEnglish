/**
 * Month grid of the study-plan calendar (SPEC 6.16): whole weeks that start on Monday. Only
 * calendar-day arithmetic is used, so time zones and daylight saving never move a day.
 */
import { addDays, daysBetween } from 'src/utils/practice-dates';

export interface CalendarDay {
  /** `YYYY-MM-DD`. */
  date: string;
  /** Day of the month, 1–31. */
  day: number;
  /** False for the leading and trailing days that belong to the neighbouring months. */
  inMonth: boolean;
}

const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;
/** A Monday; weekdays are counted from it. */
const REFERENCE_MONDAY = '2024-01-01';
const DAYS_PER_WEEK = 7;
const MONTHS_PER_YEAR = 12;

const pad = (value: number, length: number): string => String(value).padStart(length, '0');

/** The month (`YYYY-MM`) of a local date. */
export function monthOf(localDate: string): string {
  return localDate.slice(0, 7);
}

function monthIndex(month: string): number {
  const match = MONTH_PATTERN.exec(month);
  const value = Number(match?.[2] ?? 0);
  if (!match || value < 1 || value > MONTHS_PER_YEAR)
    throw new RangeError(`Invalid month: ${month}`);
  return Number(match[1]) * MONTHS_PER_YEAR + value - 1;
}

/** `month` moved by a whole number of months (negative = earlier). */
export function addMonths(month: string, delta: number): string {
  const index = monthIndex(month) + Math.trunc(delta);
  const year = Math.floor(index / MONTHS_PER_YEAR);
  return `${pad(year, 4)}-${pad(index - year * MONTHS_PER_YEAR + 1, 2)}`;
}

export function firstDayOf(month: string): string {
  monthIndex(month);
  return `${month}-01`;
}

export function lastDayOf(month: string): string {
  return addDays(firstDayOf(addMonths(month, 1)), -1);
}

/** Position of a day in a Monday-first week: Monday 0 … Sunday 6. */
export function weekdayIndex(localDate: string): number {
  const offset = daysBetween(REFERENCE_MONDAY, localDate) % DAYS_PER_WEEK;
  return offset < 0 ? offset + DAYS_PER_WEEK : offset;
}

/** First and last day of the whole weeks that show `month`. */
export function visibleRange(month: string): { from: string; to: string } {
  const first = firstDayOf(month);
  const last = lastDayOf(month);
  return {
    from: addDays(first, -weekdayIndex(first)),
    to: addDays(last, DAYS_PER_WEEK - 1 - weekdayIndex(last)),
  };
}

/** Every day from `from` to `to`, both included. */
export function datesBetween(from: string, to: string): string[] {
  return Array.from({ length: daysBetween(from, to) + 1 }, (_unused, index) =>
    addDays(from, index),
  );
}

/** The weeks of `month`, Monday first; days of the neighbouring months fill the first and last week. */
export function monthWeeks(month: string): CalendarDay[][] {
  const { from, to } = visibleRange(month);
  const days = datesBetween(from, to).map((date) => ({
    date,
    day: Number(date.slice(8)),
    inMonth: monthOf(date) === month,
  }));
  return Array.from({ length: days.length / DAYS_PER_WEEK }, (_unused, week) =>
    days.slice(week * DAYS_PER_WEEK, (week + 1) * DAYS_PER_WEEK),
  );
}

/** The same day `delta` months away, or the last day of that month when it is shorter. */
export function shiftMonth(localDate: string, delta: number): string {
  const month = addMonths(monthOf(localDate), delta);
  const last = lastDayOf(month);
  const sameDay = `${month}-${localDate.slice(8)}`;
  return sameDay > last ? last : sameDay;
}

const KEY_MOVES: Record<string, (date: string) => string> = {
  ArrowLeft: (date) => addDays(date, -1),
  ArrowRight: (date) => addDays(date, 1),
  ArrowUp: (date) => addDays(date, -DAYS_PER_WEEK),
  ArrowDown: (date) => addDays(date, DAYS_PER_WEEK),
  Home: (date) => addDays(date, -weekdayIndex(date)),
  End: (date) => addDays(date, DAYS_PER_WEEK - 1 - weekdayIndex(date)),
  PageUp: (date) => shiftMonth(date, -1),
  PageDown: (date) => shiftMonth(date, 1),
};

/** Where a calendar key moves the selected day; `undefined` for keys the grid does not handle. */
export function moveDate(localDate: string, key: string): string | undefined {
  return KEY_MOVES[key]?.(localDate);
}

const MONTH_KEYS: ReadonlySet<string> = new Set(['PageUp', 'PageDown']);

/** Keys that move a whole month: the calendar shows the month of the new day, always. */
export function isMonthKey(key: string): boolean {
  return MONTH_KEYS.has(key);
}
