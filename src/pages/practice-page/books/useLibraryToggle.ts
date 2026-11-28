import { ref, type Ref } from 'vue';
import type { WordBookSummary } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { useBooksFeedback } from './useBooksFeedback';

export interface LibraryToggle {
  /** Ids of the books whose library flag is being saved. */
  busyIds: Ref<ReadonlySet<number>>;
  /** Adds the book to "My library" or removes it; resolves the saved summary, `undefined` on failure. */
  toggle: (book: WordBookSummary) => Promise<WordBookSummary | undefined>;
}

/** Add-to-library switch of built-in books (`PATCH /books/:id { inLibrary }`); failures are toasted. */
export function useLibraryToggle(): LibraryToggle {
  const feedback = useBooksFeedback();
  const busyIds = ref<ReadonlySet<number>>(new Set());

  const setBusy = (bookId: number, busy: boolean): void => {
    const next = new Set(busyIds.value);
    if (busy) next.add(bookId);
    else next.delete(bookId);
    busyIds.value = next;
  };

  async function toggle(book: WordBookSummary): Promise<WordBookSummary | undefined> {
    setBusy(book.id, true);
    try {
      const response = await PracticeApi.patchBook(book.id, { inLibrary: !book.inLibrary });
      return response.book;
    } catch (error) {
      feedback.failure(error);
      return undefined;
    } finally {
      setBusy(book.id, false);
    }
  }

  return { busyIds, toggle };
}
