import { useI18n } from 'vue-i18n';
import type { WordBookSummary, WordOrder } from 'src/models/practice';
import { formatDate } from 'src/i18n/formatters';

export interface BookTexts {
  /** Words, chapters, (with `layout`) chapter size and order, and skipped basic words. */
  sizeLines: (book: WordBookSummary, layout?: boolean) => string[];
  /** "x / y words learned", "n mastered", "a / b chapters done". */
  progressLines: (book: WordBookSummary) => string[];
  /** "Last studied <date>" or "Not started yet". */
  studiedLine: (book: WordBookSummary) => string;
  orderLabel: (order: WordOrder) => string;
  /** A ratio 0..1 as a whole percentage in the UI language ("87%", "87 %"). */
  percentText: (ratio: number) => string;
  /** Icon and label of the add-to-library switch. */
  libraryAction: (inLibrary: boolean) => { icon: string; label: string };
}

/** Texts shared by the word book cards, the book header and the dialogs. */
export function useBookTexts(): BookTexts {
  const { t, locale } = useI18n();

  const orderLabel = (order: WordOrder): string => t(`practice.books.orders.${order}`);

  const sizeLines = (book: WordBookSummary, layout = false): string[] => {
    const lines = [
      t('practice.common.units.words', { count: book.wordCount }),
      t('practice.common.units.chapters', { count: book.chapterCount }),
    ];
    if (layout) {
      const order = orderLabel(book.wordOrder);
      lines.push(t('practice.books.stats.layout', { count: book.wordsPerChapter, order }));
    }
    if (book.skippedWords > 0) {
      lines.push(t('practice.books.stats.skipped', { count: book.skippedWords }));
    }
    return lines;
  };

  const progressLines = ({ progress, wordCount, chapterCount }: WordBookSummary): string[] => [
    t('practice.books.stats.learned', { learned: progress.learnedWords, total: wordCount }),
    t('practice.books.stats.mastered', { count: progress.masteredWords }),
    t('practice.books.stats.chapters', { done: progress.completedChapters, total: chapterCount }),
  ];

  const studiedLine = (book: WordBookSummary): string =>
    book.lastStudiedAt
      ? t('practice.books.stats.lastStudied', {
          date: formatDate(book.lastStudiedAt, locale.value),
        })
      : t('practice.books.stats.notStarted');

  const percentText = (ratio: number): string =>
    new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 0 }).format(
      ratio,
    );

  const libraryAction = (inLibrary: boolean): { icon: string; label: string } =>
    inLibrary
      ? { icon: 'pi pi-check', label: t('practice.books.catalog.added') }
      : { icon: 'pi pi-plus', label: t('practice.books.catalog.add') };

  return { sizeLines, progressLines, studiedLine, orderLabel, percentText, libraryAction };
}
