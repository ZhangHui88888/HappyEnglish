import { computed, type ComputedRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { WordBookChapter, WordBookDetail } from 'src/models/practice';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { PracticeApi } from 'src/services/practice-api';
import { useVocabularyStore } from 'src/stores/vocabulary';
import { useBooksFeedback } from './useBooksFeedback';
import { useLibraryToggle } from './useLibraryToggle';

export interface BookActions {
  libraryBusy: ComputedRef<boolean>;
  toggleLibrary: () => Promise<void>;
  /** Custom books only; confirms, deletes, returns to the word books. */
  deleteBook: () => Promise<void>;
  /** Confirms, marks every word of the chapter as known, reloads the book. */
  markChapterKnown: (chapter: WordBookChapter) => Promise<void>;
}

/** Book-level actions of the book page; `onChanged` receives the book as it is afterwards. */
export function useBookActions(
  book: () => WordBookDetail,
  onChanged: (book: WordBookDetail) => void,
): BookActions {
  const { t } = useI18n();
  const { bookTitle, chapterTitle } = usePracticeLabels();
  const navigation = usePracticeNavigation();
  const feedback = useBooksFeedback();
  const library = useLibraryToggle();
  const vocabulary = useVocabularyStore();

  const libraryBusy = computed(() => library.busyIds.value.has(book().id));

  async function toggleLibrary(): Promise<void> {
    const current = book();
    const updated = await library.toggle(current);
    if (updated) onChanged({ ...current, ...updated });
  }

  async function deleteBook(): Promise<void> {
    const current = book();
    const title = bookTitle(current);
    const confirmed = await feedback.confirmAction({
      header: t('practice.books.delete.header'),
      message: t('practice.books.delete.message', { title }),
      acceptLabel: t('practice.common.actions.delete'),
      danger: true,
    });
    if (!confirmed) return;
    try {
      await PracticeApi.deleteBook(current.id);
      feedback.success(t('practice.books.delete.done', { title }));
      // The page of the deleted book leaves the history: Back would only find "not found".
      navigation.openView('books', undefined, { replace: true });
    } catch (error) {
      feedback.failure(error);
    }
  }

  /**
   * The reader keeps its own copy of the known words: mirror what the server just applied to the
   * chapter. Never rejects — without the word list the copy catches up at the next app start.
   */
  async function mirrorChapterMastery(bookId: number, chapterId: number): Promise<void> {
    try {
      const { words } = await PracticeApi.getChapterWords(bookId, chapterId);
      vocabulary.applyServerMastery(
        words.flatMap((word) => word.entryId ?? []),
        true,
      );
    } catch {
      // The next hydrate downloads the server's list anyway.
    }
  }

  async function markChapterKnown(chapter: WordBookChapter): Promise<void> {
    const confirmed = await feedback.confirmAction({
      header: t('practice.books.markKnown.header'),
      message: t('practice.books.markKnown.message', {
        count: chapter.wordCount,
        chapter: chapterTitle(chapter),
      }),
      acceptLabel: t('practice.books.markKnown.accept'),
    });
    if (!confirmed) return;
    const bookId = book().id;
    try {
      const { updated } = await PracticeApi.bulkSetMastery({
        chapterId: chapter.id,
        mastered: true,
      });
      feedback.success(t('practice.books.markKnown.done', { count: updated }));
      const [reloaded] = await Promise.all([
        PracticeApi.getBook(bookId),
        mirrorChapterMastery(bookId, chapter.id),
      ]);
      onChanged(reloaded.book);
    } catch (error) {
      feedback.failure(error);
    }
  }

  return { libraryBusy, toggleLibrary, deleteBook, markChapterKnown };
}
