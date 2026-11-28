import type { PracticeWord, WordBookRef, WordChapterRef } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';

/** The chapter the AI example-sentence section works on, and which of its words lack an example. */

export interface ExamplesTarget {
  bookId: number;
  chapterId: number;
}

export interface ExamplesChapter {
  book: WordBookRef;
  chapter: WordChapterRef;
  /** Words in the chapter. */
  total: number;
  /** Words of the chapter without any example sentence, in chapter order. */
  missing: PracticeWord[];
}

/** The chapter's words (with meanings for the prompt) and the keys of those without an example. */
export async function loadExamplesChapter(target: ExamplesTarget): Promise<ExamplesChapter> {
  const [content, missing] = await Promise.all([
    PracticeApi.getChapterWords(target.bookId, target.chapterId),
    PracticeApi.listMissingExamples(target.chapterId),
  ]);
  const keys = new Set(missing.wordKeys);
  return {
    book: content.book,
    chapter: content.chapter,
    total: content.words.length,
    missing: content.words.filter((word) => keys.has(word.wordKey)),
  };
}

export function sameTarget(left?: ExamplesTarget, right?: ExamplesTarget): boolean {
  return left?.bookId === right?.bookId && left?.chapterId === right?.chapterId;
}

/** Same chapters in the same order (picker values are compared by id). */
export function sameChapters(
  left: readonly WordChapterRef[],
  right: readonly WordChapterRef[],
): boolean {
  return left.length === right.length && left.every((item, index) => item.id === right[index]?.id);
}
