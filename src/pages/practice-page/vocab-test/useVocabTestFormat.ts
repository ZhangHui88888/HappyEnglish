import { useI18n } from 'vue-i18n';
import type { VocabTestKind } from 'src/models/practice-plan';

export interface VocabTestFormat {
  /** "Listening vocabulary" / "Reading vocabulary" in the UI language. */
  kindLabel: (kind: VocabTestKind) => string;
  /** A count with the UI language's separators: 20,000 / 20.000 / 20 000. */
  count: (value: number) => string;
  /** A vocabulary size: "8,000 words". */
  words: (value: number) => string;
  /** A share (0–1) as a percentage in the UI language. */
  percent: (share: number) => string;
  /** A `YYYY-MM-DD` calendar day as a medium date in the UI language. */
  day: (localDate: string) => string;
}

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Names and numbers of the vocabulary test pages, formatted for the current UI language. */
export function useVocabTestFormat(): VocabTestFormat {
  const { t, locale } = useI18n();

  const count = (value: number): string => new Intl.NumberFormat(locale.value).format(value);

  // The formatted count is shown; the number itself picks the plural form ("1 word").
  const words = (value: number): string =>
    t('practice.common.units.words', { count: count(value) }, value);

  const percent = (share: number): string =>
    new Intl.NumberFormat(locale.value, { style: 'percent' }).format(share);

  // Built from the parts, never parsed as an ISO string: that would be UTC midnight and show
  // the previous day west of Greenwich.
  const day = (localDate: string): string => {
    const match = LOCAL_DATE.exec(localDate);
    if (!match) return localDate;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(date);
  };

  const kindLabel = (kind: VocabTestKind): string => t(`practice.test.kinds.${kind}`);

  return { kindLabel, count, words, percent, day };
}
