/**
 * Learner actions inside a word session: save a word (optionally into the review schedule,
 * per preference) and mark a word as known (`word-session-marks.ts`: it leaves the queue
 * without an attempt, SPEC 6.9) with an inline undo; plus the inline notices they produce
 * (never a toast inside a session). A mark is sent once its notice, and with it the undo, is
 * gone.
 */
import { onScopeDispose, ref, type Ref } from 'vue';
import type { FavoriteInput, PracticeWord } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { practiceErrorKey } from 'src/services/practice-error';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { toLocalDate } from 'src/utils/practice-dates';
import type { WordSessionCore } from './word-session-core';
import { createWordSessionMarks } from './word-session-marks';

export type WordNotice =
  | { kind: 'known'; wordKey: string; headword: string }
  | { kind: 'error'; messageKey: string };

export interface WordSessionLearner {
  readonly notice: Ref<WordNotice | null>;
  isFavorite: (word: PracticeWord) => boolean;
  isKnown: (wordKey: string) => boolean;
  toggleFavorite: (word: PracticeWord) => void;
  /** Marks the word as known, or takes a word marked known back into the session. */
  toggleKnown: (word: PracticeWord) => void;
  /** Undoes the "marked as known" of the notice. */
  undoKnown: () => void;
  dismissNotice: () => void;
  /** Shows a failed request as an inline notice. */
  showError: (error: unknown) => void;
  /** Sends a mark still waiting for its undo (before another session starts). */
  sendMarks: () => Promise<void>;
  /** The page is going away: a mark still waiting is kept for the next visit. */
  keepMarks: () => void;
}

const NOTICE_MS = 6000;

export function createWordSessionLearner(core: WordSessionCore): WordSessionLearner {
  const store = usePracticePreferencesStore();
  const notice = ref<WordNotice | null>(null);
  const favorites = ref<Record<string, boolean>>({});
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  const marks = createWordSessionMarks(core, showError);

  /** Hides the notice; a "marked as known" notice takes its undo with it. */
  function endNotice(): void {
    clearTimeout(noticeTimer);
    const ended = notice.value;
    notice.value = null;
    if (ended?.kind === 'known' && marks.isPending(ended.wordKey)) void marks.commit();
  }

  function show(next: WordNotice): void {
    endNotice();
    notice.value = next;
    noticeTimer = setTimeout(endNotice, NOTICE_MS);
  }

  function showError(error: unknown): void {
    show({ kind: 'error', messageKey: practiceErrorKey(error) });
  }

  function mark(word: PracticeWord): void {
    if (marks.mark(word)) show({ kind: 'known', wordKey: word.wordKey, headword: word.headword });
  }

  function undo(): void {
    clearTimeout(noticeTimer);
    notice.value = null;
    marks.cancel();
  }

  function toggleKnown(word: PracticeWord): void {
    if (marks.isPending(word.wordKey)) undo();
    else if (marks.isKnown(word.wordKey)) marks.unmark(word);
    else mark(word);
  }

  const isFavorite = (word: PracticeWord): boolean =>
    favorites.value[word.wordKey] ??
    core.reporter.states.value[word.wordKey]?.isFavorite ??
    word.state.isFavorite;

  function setFavorite(wordKey: string, favorite: boolean): void {
    favorites.value = { ...favorites.value, [wordKey]: favorite };
  }

  function favoriteInput(wordKey: string, favorite: boolean): FavoriteInput {
    const toReview = favorite && store.preferences.review.addFavoritesToReview;
    return {
      wordKey,
      favorite,
      ...(toReview ? { addToReview: true, localDate: toLocalDate() } : {}),
    };
  }

  function toggleFavorite(word: PracticeWord): void {
    const favorite = !isFavorite(word);
    setFavorite(word.wordKey, favorite);
    PracticeApi.setFavorite(favoriteInput(word.wordKey, favorite))
      .then(({ state }) => setFavorite(word.wordKey, state.isFavorite))
      .catch((error: unknown) => {
        setFavorite(word.wordKey, !favorite);
        showError(error);
      });
  }

  onScopeDispose(() => clearTimeout(noticeTimer));

  return {
    notice,
    isFavorite,
    isKnown: marks.isKnown,
    toggleFavorite,
    toggleKnown,
    undoKnown: () => {
      if (notice.value?.kind === 'known') undo();
    },
    dismissNotice: endNotice,
    showError,
    sendMarks: marks.commit,
    keepMarks: marks.persist,
  };
}
