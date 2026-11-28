import type { WordBookSummary, WordOrder } from 'src/models/practice';

/** "My library": every custom book and the built-in books the learner added. */
export const isInLibrary = (book: WordBookSummary): boolean =>
  book.inLibrary || book.kind === 'custom';

export interface BookShelves {
  /** Most recently studied first, then the server order. */
  library: WordBookSummary[];
  /** Built-in books in server order. */
  catalog: WordBookSummary[];
}

const studiedAt = (book: WordBookSummary): string => book.lastStudiedAt ?? '';

/** Splits `GET /books` into "My library" and "All word books". */
export function splitShelves(books: readonly WordBookSummary[]): BookShelves {
  const library = books
    .filter(isInLibrary)
    .map((book, index) => ({ book, index }))
    .sort((a, b) => studiedAt(b.book).localeCompare(studiedAt(a.book)) || a.index - b.index)
    .map(({ book }) => book);
  return { library, catalog: books.filter((book) => book.kind === 'builtin') };
}

/** Share of the book's words that were learned, 0–100. */
export function learnedPercent(learned: number, total: number): number {
  return total > 0 ? Math.min(100, Math.round((learned / total) * 100)) : 0;
}

/** Word orders a re-chaptering may use: built-in books are ranked by frequency, custom ones keep their order. */
export function orderChoices(kind: WordBookSummary['kind']): WordOrder[] {
  return kind === 'builtin'
    ? ['frequency', 'alphabet', 'shuffle']
    : ['original', 'alphabet', 'shuffle'];
}

/**
 * Basic-word lists a built-in book can leave out: the school levels below its own (middle school
 * `zk`, high school `gk`).
 */
export function basicSkipTags(examTag: string | undefined): string[] {
  if (examTag === 'zk') return [];
  return examTag === 'gk' ? ['zk'] : ['zk', 'gk'];
}
