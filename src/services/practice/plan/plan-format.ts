/**
 * Calendar texts of the study plan, formatted by `Intl` in the UI language. Local dates are
 * formatted as UTC midnights with `timeZone: 'UTC'`, so the browser's time zone never shifts them.
 */

/** 2024-01-01, a Monday, as a UTC timestamp. */
const REFERENCE_MONDAY_UTC = Date.UTC(2024, 0, 1);
const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;

/** The month grid formats dozens of dates per render; formatters are reused per locale and options. */
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  const known = formatters.get(key);
  if (known) return known;
  const created = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
  formatters.set(key, created);
  return created;
}

function utcDate(localDate: string): Date {
  const [year = 1970, month = 1, day = 1] = localDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatLocalDate(
  localDate: string,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): string {
  return formatterFor(locale, options).format(utcDate(localDate));
}

/** Weekday names from Monday to Sunday. */
export function weekdayNames(locale: string, width: 'short' | 'long'): string[] {
  const format = formatterFor(locale, { weekday: width });
  return Array.from({ length: DAYS_PER_WEEK }, (_unused, index) =>
    format.format(new Date(REFERENCE_MONDAY_UTC + index * MS_PER_DAY)),
  );
}

/** "November 2026" for the month `2026-11`. */
export function monthTitle(month: string, locale: string): string {
  return formatLocalDate(`${month}-01`, locale, { year: 'numeric', month: 'long' });
}

/** Chapter positions as compact runs: [3, 4, 5, 8] → "3–5, 8". */
export function positionRuns(positions: readonly number[]): string {
  const runs: Array<[number, number]> = [];
  for (const position of [...new Set(positions)].sort((left, right) => left - right)) {
    const last = runs[runs.length - 1];
    if (last && position === last[1] + 1) last[1] = position;
    else runs.push([position, position]);
  }
  return runs.map(([from, to]) => (from === to ? String(from) : `${from}–${to}`)).join(', ');
}
