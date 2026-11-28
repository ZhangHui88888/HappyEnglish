import type { DictionaryAccent } from 'src/models/learning';
import type { LearnerWordItem } from 'src/models/practice';

/** One block of a word list; the mistake book groups its rows by the day of the last mistake. */
export interface WordListGroupData {
  key: string;
  heading?: string;
  items: LearnerWordItem[];
}

/** One tab of `ListTabs`; `count` is shown as a badge next to the label. */
export interface ListTab {
  value: string;
  label: string;
  count?: number;
}

export interface DateGroup<T> {
  /** The local date `YYYY-MM-DD`, or `''` for items without one. */
  date: string;
  items: T[];
}

/** IPA of a list item in the reader's accent, falling back to the other accent. */
export function phoneticOf(
  item: Pick<LearnerWordItem, 'phoneticUk' | 'phoneticUs'>,
  accent: DictionaryAccent,
): string {
  const preferred = accent === 'en-US' ? item.phoneticUs : item.phoneticUk;
  return preferred ?? item.phoneticUk ?? item.phoneticUs ?? '';
}

/** Part of speech and the first senses, else the first line of the full definition; `''` when none. */
export function meaningOf(item: Pick<LearnerWordItem, 'shortDefinition' | 'definition'>): string {
  const short = item.shortDefinition;
  if (short) return [short.pos, short.text].filter((part) => part !== '').join(' ');
  return item.definition.split('\n')[0]?.trim() ?? '';
}

/** A local calendar date `YYYY-MM-DD` at local midnight (a date string is never read as UTC). */
export function localDateValue(localDate: string): Date {
  const [year = Number.NaN, month = Number.NaN, day = Number.NaN] = localDate
    .split('-')
    .map(Number);
  return new Date(year, month - 1, day);
}

/** Items grouped by the day of their last mistake, in the order the days first appear. */
export function groupByDate<T extends { lastWrongDate?: string }>(
  items: readonly T[],
): DateGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const date = item.lastWrongDate ?? '';
    const group = groups.get(date);
    if (group) group.push(item);
    else groups.set(date, [item]);
  }
  return [...groups].map(([date, grouped]) => ({ date, items: grouped }));
}
