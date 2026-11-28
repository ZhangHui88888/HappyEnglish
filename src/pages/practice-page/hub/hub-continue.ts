import type { WordBookSummary } from 'src/models/practice';
import { isInLibrary } from '../books/book-library';

/** When the book was last studied, in ms; never studied (or an unreadable date) sorts last. */
function studiedAt(book: WordBookSummary): number {
  const time = book.lastStudiedAt === undefined ? Number.NaN : Date.parse(book.lastStudiedAt);
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/**
 * The word book the study hub continues: the one studied last, else the first book of the
 * library (custom books and added built-in ones) that was never practised. `undefined` when
 * nothing was studied and the library is empty.
 */
export function pickContinueBook(books: readonly WordBookSummary[]): WordBookSummary | undefined {
  let latest: WordBookSummary | undefined;
  let latestAt = Number.NEGATIVE_INFINITY;
  for (const book of books) {
    const at = studiedAt(book);
    if (at > latestAt) {
      latest = book;
      latestAt = at;
    }
  }
  return latest ?? books.find(isInLibrary);
}
