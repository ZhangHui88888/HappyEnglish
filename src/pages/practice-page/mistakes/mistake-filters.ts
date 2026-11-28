import type { ErrorWordQuery, WordChapterRef, WordStepMode } from 'src/models/practice';

/** What the filter bar of the mistake book edits. */
export interface MistakeFilters {
  q: string;
  /** Last mistake on or after this local date (`''` = no limit). */
  from: string;
  /** Last mistake on or before this local date (`''` = no limit). */
  to: string;
  bookId: number | undefined;
  /** Chapter picker selection; only the first chapter is used (single select). */
  chapters: WordChapterRef[];
  mode: WordStepMode | '';
  /** 0 = any number of mistakes. */
  minWrong: number;
}

export function emptyMistakeFilters(): MistakeFilters {
  return { q: '', from: '', to: '', bookId: undefined, chapters: [], mode: '', minWrong: 0 };
}

/**
 * The mistake-book filter in the form of `GET /words/errors` and of a session's `errorFilter`:
 * only the fields in use, so both requests see exactly the same set of words.
 */
export function mistakeQuery(filters: MistakeFilters): ErrorWordQuery {
  const q = filters.q.trim();
  const chapterId = filters.bookId === undefined ? undefined : filters.chapters[0]?.id;
  return {
    ...(q ? { q } : {}),
    ...(filters.bookId === undefined ? {} : { bookId: filters.bookId }),
    ...(chapterId === undefined ? {} : { chapterId }),
    ...(filters.mode ? { mode: filters.mode } : {}),
    ...(filters.minWrong > 0 ? { minWrong: filters.minWrong } : {}),
    ...(filters.from ? { from: filters.from } : {}),
    ...(filters.to ? { to: filters.to } : {}),
  };
}

/** Filters in use besides the search text (a book and its chapter count as one). */
export function activeFilterCount(filters: MistakeFilters): number {
  return Object.keys(mistakeQuery(filters)).filter((key) => key !== 'q' && key !== 'chapterId')
    .length;
}
