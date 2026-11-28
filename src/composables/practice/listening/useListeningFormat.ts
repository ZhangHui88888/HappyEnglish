import { useI18n } from 'vue-i18n';
import { formatDate } from 'src/i18n/formatters';
import type { ListeningMaterialSummary } from 'src/models/practice-listening';

/** Look of an inline message of the listening pages. */
export type ListeningTone = 'info' | 'success' | 'danger' | 'busy';

export interface ListeningFormat {
  /** "Novel chapter · <novel title>", "Custom text" or "AI story". */
  sourceLabel: (material: Pick<ListeningMaterialSummary, 'sourceType' | 'bookTitle'>) => string;
  /** "12 sentences · 340 words". */
  sizeLabel: (material: Pick<ListeningMaterialSummary, 'sentenceCount' | 'wordCount'>) => string;
  /** An accuracy between 0 and 1 as a whole percentage. */
  percent: (accuracy: number) => string;
  /** A timestamp or a `YYYY-MM-DD` calendar date, as a date in the UI language. */
  date: (value: string) => string;
}

const SEPARATOR = ' · ';
const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A calendar date is a day of the local calendar; parsing it as UTC could shift it by a day. */
function toDate(value: string): Date | string {
  const match = LOCAL_DATE.exec(value);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : value;
}

/** Labels shared by the listening view, the sentence mistakes panel and the material picker. */
export function useListeningFormat(): ListeningFormat {
  const { t, locale } = useI18n();

  const sourceLabel: ListeningFormat['sourceLabel'] = (material) => {
    const source = t(`practice.listening.sources.${material.sourceType}`);
    return material.bookTitle ? `${source}${SEPARATOR}${material.bookTitle}` : source;
  };

  const sizeLabel: ListeningFormat['sizeLabel'] = (material) =>
    [
      t('practice.common.units.sentences', { count: material.sentenceCount }),
      t('practice.common.units.words', { count: material.wordCount }),
    ].join(SEPARATOR);

  const percent = (accuracy: number): string =>
    t('practice.common.units.percent', { count: Math.round(accuracy * 100) });

  const date = (value: string): string => formatDate(toDate(value), locale.value);

  return { sourceLabel, sizeLabel, percent, date };
}
