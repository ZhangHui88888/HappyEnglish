/** Dates and times: days of the year, years and clock times. */
import type { DictionaryAccent } from 'src/models/learning';
import { clockTimeItem } from './clock-time';
import { pick, pickWeighted, randomInt, unique } from './drill-random';
import type { DrillItem, DrillOptions, WeightedFactory } from './drill-types';
import { cardinalWords, ordinalNumber, ordinalWords } from './spoken-words';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const SEPTEMBER = 8;
const YEAR_RANGES: ReadonlyArray<readonly [number, readonly [from: number, to: number]]> = [
  [1, [1800, 1899]],
  [3, [1900, 1999]],
  [2, [2000, 2035]],
];

/** "March", "Mar" (and "Sept"). */
function monthNames(month: number): string[] {
  const name = MONTHS[month] ?? '';
  return unique([name, name.slice(0, 3), ...(month === SEPTEMBER ? ['Sept'] : [])]);
}

/** "3 March", "March 3", "3rd Mar", "Mar 3rd", "3rd of March", "the 3rd of March", … */
function writtenDates(day: number, month: number): string[] {
  const name = MONTHS[month] ?? '';
  const days = [String(day), ordinalNumber(day)];
  const pairs = monthNames(month).flatMap((monthName) =>
    days.flatMap((dayName) => [`${dayName} ${monthName}`, `${monthName} ${dayName}`]),
  );
  return [...pairs, `${ordinalNumber(day)} of ${name}`, `the ${ordinalNumber(day)} of ${name}`];
}

export function calendarDateItem({ random, accent }: DrillOptions): DrillItem {
  const month = randomInt(random, 0, 11);
  const day = randomInt(random, 1, DAYS_IN_MONTH[month] ?? 28);
  const name = MONTHS[month] ?? '';
  const ordinal = ordinalWords(day);
  const british = accent === 'en-GB';
  const spoken = pick(
    random,
    british
      ? [`the ${ordinal} of ${name}`, `${name} the ${ordinal}`]
      : [`${name} ${ordinal}`, `the ${ordinal} of ${name}`],
  );
  const answer = british ? `${day} ${name}` : `${name} ${day}`;
  return { answer, accepted: unique([answer, ...writtenDates(day, month)]), spoken, hint: 'date' };
}

/** 1998 → "nineteen ninety-eight", 1905 → "nineteen oh five", 2005 → "two thousand and five". */
function yearWords(year: number, accent: DictionaryAccent): string {
  const century = Math.floor(year / 100);
  const rest = year % 100;
  if (century === 20 && rest < 10) {
    const joint = accent === 'en-GB' ? 'and ' : '';
    return rest === 0 ? 'two thousand' : `two thousand ${joint}${cardinalWords(rest)}`;
  }
  if (rest === 0) return `${cardinalWords(century)} hundred`;
  const tail = rest < 10 ? `oh ${cardinalWords(rest)}` : cardinalWords(rest);
  return `${cardinalWords(century)} ${tail}`;
}

function yearItem({ random, accent }: DrillOptions): DrillItem {
  const [from, to] = pickWeighted(random, YEAR_RANGES);
  const year = randomInt(random, from, to);
  return {
    answer: String(year),
    accepted: [String(year)],
    spoken: yearWords(year, accent),
    hint: 'year',
  };
}

const DATE_ITEMS: readonly WeightedFactory[] = [
  [3, calendarDateItem],
  [2, yearItem],
  [3, clockTimeItem],
];

export function dateDrillItem(options: DrillOptions): DrillItem {
  return pickWeighted(options.random, DATE_ITEMS)(options);
}
