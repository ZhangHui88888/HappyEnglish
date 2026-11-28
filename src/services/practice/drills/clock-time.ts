/** Clock times: "half past seven", "quarter to ten", "six oh five", "seven thirty p.m.". */
import { pick, randomInt, unique } from './drill-random';
import type { DrillItem, DrillOptions } from './drill-types';
import { cardinalWords } from './spoken-words';

type Period = 'am' | 'pm';

const PERIODS: readonly Period[] = ['am', 'pm'];
const SPOKEN_PERIODS: Readonly<Record<Period, string>> = { am: 'a.m.', pm: 'p.m.' };

const twoDigits = (n: number): string => String(n).padStart(2, '0');

/** The British way: "five o'clock", "quarter past eight", "twenty to six". */
function pastOrTo(hour: number, minute: number): string {
  const next = (hour % 12) + 1;
  if (minute === 0) return `${cardinalWords(hour)} o'clock`;
  if (minute === 15) return `quarter past ${cardinalWords(hour)}`;
  if (minute === 30) return `half past ${cardinalWords(hour)}`;
  if (minute === 45) return `quarter to ${cardinalWords(next)}`;
  return minute < 30
    ? `${cardinalWords(minute)} past ${cardinalWords(hour)}`
    : `${cardinalWords(60 - minute)} to ${cardinalWords(next)}`;
}

/** Hours and minutes read out: "seven thirty", "six oh five", "seven p.m.". */
function digitalTime(hour: number, minute: number, period: Period | undefined): string {
  const tail = period ? ` ${SPOKEN_PERIODS[period]}` : '';
  if (minute === 0) return `${cardinalWords(hour)}${tail || " o'clock"}`;
  const minutes = minute < 10 ? `oh ${cardinalWords(minute)}` : cardinalWords(minute);
  return `${cardinalWords(hour)} ${minutes}${tail}`;
}

/** "7:30", "7.30", "07:30", "07.30" (and "7" for a full hour). */
function clockForms(hour: number, minute: number): string[] {
  const mm = twoDigits(minute);
  const fullHour = minute === 0 ? [String(hour)] : [];
  return unique([
    `${hour}:${mm}`,
    `${hour}.${mm}`,
    `${twoDigits(hour)}:${mm}`,
    `${twoDigits(hour)}.${mm}`,
    ...fullHour,
  ]);
}

/** The same time on the 24-hour clock: 7:30 p.m. → "19:30", "19.30". */
function twentyFourHourForms(hour: number, minute: number, period: Period): string[] {
  return clockForms((hour % 12) + (period === 'pm' ? 12 : 0), minute).filter(
    (form) => form.includes(':') || form.includes('.'),
  );
}

function writtenTimes(hour: number, minute: number, period: Period | undefined): string[] {
  const forms = clockForms(hour, minute);
  if (!period) return minute === 0 ? [...forms, `${hour} o'clock`] : forms;
  const marks = [period, SPOKEN_PERIODS[period]];
  const twelveHour = forms.flatMap((form) =>
    marks.flatMap((mark) => [`${form} ${mark}`, `${form}${mark}`]),
  );
  return [...twelveHour, ...twentyFourHourForms(hour, minute, period)];
}

export function clockTimeItem({ random }: DrillOptions): DrillItem {
  const hour = randomInt(random, 1, 12);
  const minute = randomInt(random, 0, 11) * 5;
  const digital = random() < 0.4;
  const period = digital && random() < 0.5 ? pick(random, PERIODS) : undefined;
  const answer = `${hour}:${twoDigits(minute)}${period ? ` ${period}` : ''}`;
  return {
    answer,
    accepted: unique([answer, ...writtenTimes(hour, minute, period)]),
    spoken: digital ? digitalTime(hour, minute, period) : pastOrTo(hour, minute),
    hint: 'time',
  };
}
