import { ref, type Ref } from 'vue';
import type { WordBookChapter, WordSessionMode } from 'src/models/practice';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { continueChapter } from './book-continue';

export interface ChapterLaunch {
  bookId: number;
  chapterId: number;
  /** Opened as it is unless `restart` or `mode` asks for a new session. */
  unfinishedSessionId?: number;
  /** Omitted: the learner's last word mode (`usePracticeNavigation`). */
  mode?: WordSessionMode;
  restart?: boolean;
  includeMastered?: boolean;
}

export interface LaunchFailure {
  bookId: number;
  /** Absent when the book itself could not be loaded. */
  chapterId?: number;
  error: unknown;
  launch?: ChapterLaunch;
}

export interface LaunchPending {
  bookId: number;
  chapterId?: number;
}

export interface BookLauncher {
  /** Book (and chapter) a session is being started for. */
  pending: Ref<LaunchPending | null>;
  failure: Ref<LaunchFailure | null>;
  launchChapter: (launch: ChapterLaunch) => Promise<void>;
  /**
   * "Continue" at a chapter: its unfinished session as it is, else a new session in a mode that
   * counts for the chapter (walkman never does, so it falls back to dictation).
   */
  continueAt: (bookId: number, chapter: WordBookChapter) => Promise<void>;
  /** Loads the book and continues it at `continueChapter`. */
  continueBook: (bookId: number) => Promise<void>;
  /** Repeats the failed start with mastered words included (after `all_mastered`). */
  retryWithMastered: () => Promise<void>;
  dismiss: () => void;
}

type OpenableLaunch = ChapterLaunch & { unfinishedSessionId: number };

/** Walkman sessions never count as studying a chapter: "continue" would repeat the same chapter. */
const CONTINUE_FALLBACK_MODE: WordSessionMode = 'dictation';

const isOpenable = (launch: ChapterLaunch): launch is OpenableLaunch =>
  launch.unfinishedSessionId !== undefined && !launch.restart && launch.mode === undefined;

function continueLaunch(
  bookId: number,
  chapter: WordBookChapter,
  lastWordMode: WordSessionMode,
): ChapterLaunch {
  const unfinished = chapter.unfinishedSessionId;
  if (unfinished !== undefined) {
    return { bookId, chapterId: chapter.id, unfinishedSessionId: unfinished };
  }
  return {
    bookId,
    chapterId: chapter.id,
    ...(lastWordMode === 'walkman' ? { mode: CONTINUE_FALLBACK_MODE } : {}),
  };
}

/** The chapter "continue" leads to in a freshly loaded book. */
async function loadContinueChapter(bookId: number): Promise<WordBookChapter> {
  const { book } = await PracticeApi.getBook(bookId);
  const chapter = continueChapter(book);
  if (!chapter) throw new ApiError('', 409, 'no_words_available');
  return chapter;
}

/** Opens or starts chapter sessions of word books; a failed start is kept for an inline notice. */
export function useBookLauncher(): BookLauncher {
  const navigation = usePracticeNavigation();
  const preferences = usePracticePreferencesStore();
  const pending = ref<LaunchPending | null>(null);
  const failure = ref<LaunchFailure | null>(null);

  async function launchChapter(launch: ChapterLaunch): Promise<void> {
    failure.value = null;
    if (isOpenable(launch)) {
      navigation.openWordSession(launch.unfinishedSessionId);
      return;
    }
    pending.value = { bookId: launch.bookId, chapterId: launch.chapterId };
    try {
      await navigation.startWordSession({
        kind: 'chapter',
        bookId: launch.bookId,
        chapterId: launch.chapterId,
        ...(launch.mode ? { mode: launch.mode } : {}),
        ...(launch.includeMastered ? { includeMastered: true } : {}),
      });
    } catch (error) {
      failure.value = { bookId: launch.bookId, chapterId: launch.chapterId, error, launch };
    } finally {
      pending.value = null;
    }
  }

  const continueAt = (bookId: number, chapter: WordBookChapter): Promise<void> =>
    launchChapter(continueLaunch(bookId, chapter, preferences.preferences.lastWordMode));

  async function continueBook(bookId: number): Promise<void> {
    failure.value = null;
    pending.value = { bookId };
    const chapter = await loadContinueChapter(bookId).catch((error: unknown) => {
      failure.value = { bookId, error };
      return undefined;
    });
    pending.value = null;
    if (chapter) await continueAt(bookId, chapter);
  }

  async function retryWithMastered(): Promise<void> {
    const launch = failure.value?.launch;
    if (launch) await launchChapter({ ...launch, restart: true, includeMastered: true });
  }

  const dismiss = (): void => {
    failure.value = null;
  };

  return { pending, failure, launchChapter, continueAt, continueBook, retryWithMastered, dismiss };
}
