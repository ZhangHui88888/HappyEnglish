import type { WordBookChapter, WordBookDetail } from 'src/models/practice';

/** Every word of the chapter is mastered, so a new session of it would be refused (`all_mastered`). */
const isAllMastered = (chapter: WordBookChapter): boolean =>
  chapter.masteredWords >= chapter.wordCount;

/**
 * A chapter still to be done: it has an unfinished session (reopened as it is), or no regular
 * session of it was completed yet and it still has words to practise.
 */
const isChapterOpen = (chapter: WordBookChapter): boolean =>
  chapter.unfinishedSessionId !== undefined || (!chapter.completed && !isAllMastered(chapter));

/** Answered and total words of the chapter's unfinished session; `undefined` without one. */
export function unfinishedProgress(
  chapter: WordBookChapter,
): { done: number; total: number } | undefined {
  if (chapter.unfinishedSessionId === undefined) return undefined;
  return {
    done: chapter.unfinishedCompleted ?? 0,
    // The session may skip mastered words; without its size the chapter size is the best guess.
    total: chapter.unfinishedTotal || chapter.wordCount,
  };
}

/** `chapters` starting at `index`, wrapping around to the first ones. */
const rotate = (chapters: readonly WordBookChapter[], index: number): WordBookChapter[] => [
  ...chapters.slice(index),
  ...chapters.slice(0, index),
];

/**
 * The chapter "continue" leads to: the last studied chapter while it is open, else the next open
 * chapter after it (wrapping around to the first chapters), else — every chapter done — the one
 * after the last studied chapter that still has words to practise. `undefined` for a book without
 * chapters or with every word mastered.
 */
export function continueChapter(
  book: Pick<WordBookDetail, 'chapters' | 'lastChapterId'>,
): WordBookChapter | undefined {
  const { chapters } = book;
  const last = chapters.findIndex((chapter) => chapter.id === book.lastChapterId);
  const open = rotate(chapters, Math.max(last, 0)).find(isChapterOpen);
  return open ?? rotate(chapters, last + 1).find((chapter) => !isAllMastered(chapter));
}
