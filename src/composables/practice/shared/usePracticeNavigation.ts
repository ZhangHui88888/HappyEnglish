import { useRouter, type LocationQueryRaw } from 'vue-router';
import type { PracticeView } from 'src/constants/practice';
import type { StartWordSessionInput, WordSessionKind, WordSessionMode } from 'src/models/practice';
import type { ListeningMode } from 'src/models/practice-listening';
import { PracticeApi } from 'src/services/practice-api';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { toLocalDate } from 'src/utils/practice-dates';

/** What a caller decides about a new word session; the rest comes from the clock and preferences. */
export type WordSessionRequest = Omit<
  StartWordSessionInput,
  'localDate' | 'mode' | 'shuffle' | 'dailyLimit'
> & { mode?: WordSessionMode };

export interface ListeningTarget {
  /** Omit together with `scope: 'errors'` for the sentence mistakes of every material. */
  materialId?: number;
  mode: ListeningMode;
  /** Ordinal of the sentence to start at instead of resuming. */
  from?: number;
  scope?: 'all' | 'review' | 'errors';
}

export interface TypingTarget {
  source: 'errors' | 'chapter' | 'material' | 'custom';
  mode: 'normal' | 'game';
  bookId?: number;
  chapterId?: number;
  materialId?: number;
}

export interface PracticeNavigation {
  /** `replace` swaps the current history entry (e.g. leaving a page whose subject was deleted). */
  openView: (
    view: PracticeView | 'hub',
    query?: Record<string, string>,
    options?: { replace?: boolean },
  ) => void;
  openBook: (bookId: number) => void;
  /** Creates the session on the server, then opens it. Rejects with the `ApiError` on failure. */
  startWordSession: (input: WordSessionRequest, options?: { replace?: boolean }) => Promise<void>;
  openWordSession: (sessionId: number, options?: { replace?: boolean }) => void;
  /** `replace` swaps the current history entry (e.g. "practise these again" from a report). */
  openListening: (target: ListeningTarget, options?: { replace?: boolean }) => void;
  openTyping: (target: TypingTarget) => void;
  /** Every call starts a new round: the URL carries a fresh `seed`, so a reload restores that round. */
  openDrill: (type: string, count: number) => void;
  openVocabTest: (testId: number) => void;
  /** Goes back in history when the app has a previous entry, else replaces with `fallback`. */
  exitSession: (fallback?: PracticeView | 'hub') => void;
}

const PRACTICE_PATH = '/practice';
/** Round seeds are 1 … 2147483646 (the range of the drills' Park–Miller generator). */
const MAX_ROUND_SEED = 2147483646;
const SESSION_PATH = `${PRACTICE_PATH}/session`;

/** Path of a practice view: `/practice` for the hub, `/practice/<view>` for every other one. */
export function practiceViewPath(view: PracticeView | 'hub'): string {
  return view === 'hub' ? PRACTICE_PATH : `${PRACTICE_PATH}/${view}`;
}

/** A review cannot run as walkman (nothing is answered), so that preference falls back. */
function defaultWordMode(kind: WordSessionKind, lastWordMode: WordSessionMode): WordSessionMode {
  return kind === 'review' && lastWordMode === 'walkman' ? 'dictation' : lastWordMode;
}

/** vue-router keeps the previous in-app location in the history state; it is null for the first one. */
function hasPreviousEntry(): boolean {
  const state = window.history.state as { back?: unknown } | null;
  return typeof state?.back === 'string' && state.back !== '';
}

/**
 * The only way to move between practice views and into sessions (URLs of SPEC §7). Every
 * helper navigates with the complete URL as a string, e.g. `/practice/session/words?session=7`.
 */
export function usePracticeNavigation(): PracticeNavigation {
  const router = useRouter();
  const store = usePracticePreferencesStore();

  /** `path?query` in the router's own encoding; `undefined` values are left out. */
  const urlOf = (path: string, query: LocationQueryRaw = {}): string =>
    router.resolve({ path, query }).fullPath;

  const open = (path: string, query?: LocationQueryRaw, replace = false): void => {
    const url = urlOf(path, query);
    void (replace ? router.replace(url) : router.push(url));
  };

  const openView = (
    view: PracticeView | 'hub',
    query?: Record<string, string>,
    options: { replace?: boolean } = {},
  ): void => {
    open(practiceViewPath(view), query, options.replace === true);
  };

  const openBook = (bookId: number): void => {
    open(`${PRACTICE_PATH}/books/${bookId}`);
  };

  const openWordSession = (sessionId: number, options: { replace?: boolean } = {}): void => {
    const url = urlOf(`${SESSION_PATH}/words`, { session: sessionId });
    void (options.replace ? router.replace(url) : router.push(url));
  };

  const startWordSession = async (
    input: WordSessionRequest,
    options: { replace?: boolean } = {},
  ): Promise<void> => {
    const state = await PracticeApi.startSession({
      ...input,
      mode: input.mode ?? defaultWordMode(input.kind, store.preferences.lastWordMode),
      localDate: toLocalDate(),
      shuffle: store.preferences.answer.shuffle,
      dailyLimit: store.preferences.review.dailyLimit,
    });
    openWordSession(state.session.id, options);
  };

  const openListening = (
    { materialId, mode, from, scope }: ListeningTarget,
    options: { replace?: boolean } = {},
  ): void => {
    const url = urlOf(
      `${SESSION_PATH}/listening`,
      materialId === undefined ? { scope, mode } : { material: materialId, mode, from, scope },
    );
    void (options.replace ? router.replace(url) : router.push(url));
  };

  const openTyping = ({ source, mode, bookId, chapterId, materialId }: TypingTarget): void => {
    open(`${SESSION_PATH}/typing`, {
      source,
      mode,
      book: bookId,
      chapter: chapterId,
      material: materialId,
    });
  };

  const openDrill = (type: string, count: number): void => {
    const seed = Math.floor(Math.random() * MAX_ROUND_SEED) + 1;
    open(`${SESSION_PATH}/drill`, { type, count, seed });
  };

  const openVocabTest = (testId: number): void => {
    open(`${SESSION_PATH}/vocab-test`, { test: testId });
  };

  const exitSession = (fallback: PracticeView | 'hub' = 'hub'): void => {
    if (hasPreviousEntry()) router.back();
    else void router.replace(practiceViewPath(fallback));
  };

  return {
    openView,
    openBook,
    startWordSession,
    openWordSession,
    openListening,
    openTyping,
    openDrill,
    openVocabTest,
    exitSession,
  };
}
