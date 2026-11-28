import { useI18n } from 'vue-i18n';
import type { LearnerWordItem } from 'src/models/practice';
import { useReaderStore } from 'src/stores/reader';
import { addDays, toLocalDate } from 'src/utils/practice-dates';
import { localDateValue, meaningOf, phoneticOf } from './word-list-format';

/** Display texts of word-list rows in the UI language and the reader's accent. */
export interface WordListLabels {
  phonetic: (item: LearnerWordItem) => string;
  /** Short meaning, or "no definition available". */
  meaning: (item: LearnerWordItem) => string;
  /** "Today", "Yesterday" or the date of a local day `YYYY-MM-DD`; `''` for `''`. */
  dayHeading: (localDate: string) => string;
  /** Medium date of an ISO timestamp (saved, mastered…). */
  dateOf: (timestamp: string) => string;
}

const DAY_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
};

export function useWordListLabels(): WordListLabels {
  const { t, locale } = useI18n();
  const reader = useReaderStore();

  /** A broken date from the server is shown as it is instead of breaking the list. */
  const format = (date: Date, options: Intl.DateTimeFormatOptions, fallback: string): string =>
    Number.isNaN(date.getTime())
      ? fallback
      : new Intl.DateTimeFormat(locale.value, options).format(date);

  const dayHeading = (localDate: string): string => {
    if (localDate === '') return '';
    const today = toLocalDate();
    if (localDate === today) return t('practice.common.labels.today');
    if (localDate === addDays(today, -1)) return t('practice.mistakes.list.yesterday');
    return format(localDateValue(localDate), DAY_FORMAT, localDate);
  };

  return {
    phonetic: (item) => phoneticOf(item, reader.wordPronunciation),
    meaning: (item) => meaningOf(item) || t('practice.common.wordCard.noDefinition'),
    dayHeading,
    dateOf: (timestamp) => format(new Date(timestamp), { dateStyle: 'medium' }, timestamp),
  };
}
