import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { toLocalDate } from 'src/utils/practice-dates';
import { durationOf, minutesOf, utcDay } from './stats-values';

/**
 * How one local date is written: on the chart axis ("11/28"), on its own ("Fri, Nov 28") or on
 * its own with the year ("Sat, Feb 27, 2027").
 */
export type DayStyle = 'axis' | 'day' | 'dayYear';

const DAY_OPTIONS: Record<DayStyle, Intl.DateTimeFormatOptions> = {
  axis: { month: 'numeric', day: 'numeric', timeZone: 'UTC' },
  day: { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' },
  dayYear: { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' },
};
const RANGE_OPTIONS: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
};
/** Timestamps are moments, so they are shown in the browser's own time zone. */
const TIMESTAMP_OPTIONS: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

export interface StatsFormat {
  /** A count with the digit grouping of the UI language. */
  count: (value: number) => string;
  /** Milliseconds as whole minutes, digits grouped. */
  minutes: (activeMs: number) => string;
  /** Milliseconds as "45 s" below one minute, as "12 min" from then on. */
  duration: (activeMs: number) => string;
  /** A ratio (0..1) as a whole percentage. */
  percent: (ratio: number) => string;
  /** A local date (`YYYY-MM-DD`); an invalid value is returned as it is. */
  day: (localDate: string, style?: DayStyle) => string;
  /** A coming day ("Wed, Dec 2"), with the year when it is not in the current year. */
  dueDay: (localDate: string) => string;
  /** Two local dates as one range in the UI language ("Nov 22 – 28"). */
  dayRange: (from: string, to: string) => string;
  /** An ISO timestamp with the time of day; an invalid value is returned as it is. */
  timestamp: (iso: string) => string;
}

/** Numbers, durations and dates of the statistics pages, written with `Intl` in the UI language. */
export function useStatsFormat(): StatsFormat {
  const { t, locale } = useI18n();
  const numbers = computed(() => new Intl.NumberFormat(locale.value));
  const dayFormats = computed(
    (): Record<DayStyle, Intl.DateTimeFormat> => ({
      axis: new Intl.DateTimeFormat(locale.value, DAY_OPTIONS.axis),
      day: new Intl.DateTimeFormat(locale.value, DAY_OPTIONS.day),
      dayYear: new Intl.DateTimeFormat(locale.value, DAY_OPTIONS.dayYear),
    }),
  );
  const ranges = computed(() => new Intl.DateTimeFormat(locale.value, RANGE_OPTIONS));
  const timestamps = computed(() => new Intl.DateTimeFormat(locale.value, TIMESTAMP_OPTIONS));

  const count = (value: number): string => numbers.value.format(value);

  // The formatted count is shown; the number itself picks the plural form of the message.
  const duration = (activeMs: number): string => {
    const { unit, count: amount } = durationOf(activeMs);
    return t(`practice.common.units.${unit}`, { count: count(amount) }, amount);
  };

  const day = (localDate: string, style: DayStyle = 'day'): string => {
    const date = utcDay(localDate);
    return date ? dayFormats.value[style].format(date) : localDate;
  };

  const dueDay = (localDate: string): string =>
    day(localDate, localDate.slice(0, 4) === toLocalDate().slice(0, 4) ? 'day' : 'dayYear');

  const dayRange = (from: string, to: string): string => {
    const start = utcDay(from);
    const end = utcDay(to);
    return start && end ? ranges.value.formatRange(start, end) : to;
  };

  const timestamp = (iso: string): string => {
    const moment = new Date(iso);
    return Number.isNaN(moment.getTime()) ? iso : timestamps.value.format(moment);
  };

  return {
    count,
    minutes: (activeMs) => count(minutesOf(activeMs)),
    duration,
    percent: (ratio) => t('practice.common.units.percent', { count: Math.round(ratio * 100) }),
    day,
    dueDay,
    dayRange,
    timestamp,
  };
}
