import { computed, type ComputedRef } from 'vue';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';

interface Identified {
  id: string;
}

export interface ReaderListeningLink {
  /** True while the reader has no book or no chapter selected. */
  disabled: ComputedRef<boolean>;
  /** Opens `/practice/listening?book=<id>&chapter=<id>`, which imports the chapter on arrival. */
  open: () => void;
}

/** The "intensive listening" button of the reader toolbars (desktop / phone and tablet). */
export function useReaderListeningLink(
  book: () => Identified | null,
  chapter: () => Identified | null,
): ReaderListeningLink {
  const { openView } = usePracticeNavigation();
  const target = computed(() => {
    const bookId = book()?.id;
    const chapterId = chapter()?.id;
    return bookId && chapterId ? { book: bookId, chapter: chapterId } : undefined;
  });

  return {
    disabled: computed(() => target.value === undefined),
    open: () => {
      if (target.value) openView('listening', target.value);
    },
  };
}
