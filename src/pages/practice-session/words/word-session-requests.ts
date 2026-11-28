/**
 * The sessions a word session leads to (SPEC 6.9, §7 launch rules): the same selection in
 * another mode, another chapter of the book, the wrong words again, the next chapter.
 */
import type { WordSessionRequest } from 'src/composables/practice/shared/usePracticeNavigation';
import { WORD_SESSION_MODES } from 'src/constants/practice';
import type { WordSessionMode, WordSessionState } from 'src/models/practice';

/** The server refuses a review in walkman mode (nothing would be answered). */
function canRunMode(state: WordSessionState, mode: WordSessionMode): boolean {
  return state.session.kind !== 'review' || mode !== 'walkman';
}

/** Modes the session cannot switch to: a review has no walkman, a deleted chapter has none. */
export function unavailableModes(state: WordSessionState): WordSessionMode[] {
  return WORD_SESSION_MODES.filter((mode) => !canRunMode(state, mode) || !modeRequest(state, mode));
}

/** The chapter of a chapter session, with its book when that still exists. */
function chapterTarget(state: WordSessionState, chapterId: number, mode: WordSessionMode) {
  const book = state.session.book;
  return { kind: 'chapter' as const, mode, chapterId, ...(book ? { bookId: book.id } : {}) };
}

/**
 * The same words in `mode`: the chapter (or the subset run again), the due words of a review,
 * the selected mistakes or saved words. `undefined` when the chapter no longer exists.
 */
export function modeRequest(
  state: WordSessionState,
  mode: WordSessionMode,
): WordSessionRequest | undefined {
  const { session } = state;
  const wordKeys = state.words.map((word) => word.wordKey);
  if (session.kind === 'review') return { kind: 'review', mode };
  if (session.kind === 'errors' || session.kind === 'favorites') {
    return { kind: session.kind, mode, wordKeys };
  }
  if (session.kind !== 'chapter' || !session.chapter) return undefined;
  const subset = session.meta.subset === true ? { wordKeys } : {};
  return { ...chapterTarget(state, session.chapter.id, mode), ...subset };
}

export function chapterRequest(
  state: WordSessionState,
  chapterId: number,
  mode: WordSessionMode,
): WordSessionRequest {
  return chapterTarget(state, chapterId, mode);
}

/**
 * The wrong words again (SPEC §7): a subset run of the chapter, or the same kind with explicit
 * words. A review cannot take a selection, so its wrong words (now in the mistake book) run as
 * a mistake practice.
 */
export function againRequest(
  state: WordSessionState,
  wordKeys: string[],
  mode: WordSessionMode,
): WordSessionRequest | undefined {
  const { session } = state;
  if (wordKeys.length === 0) return undefined;
  if (session.kind === 'chapter' && session.chapter) {
    return { ...chapterTarget(state, session.chapter.id, mode), wordKeys };
  }
  return { kind: session.kind === 'favorites' ? 'favorites' : 'errors', mode, wordKeys };
}

export function nextChapterRequest(
  state: WordSessionState,
  mode: WordSessionMode,
): WordSessionRequest | undefined {
  const next = state.nextChapterId;
  return state.session.kind === 'chapter' && next !== undefined
    ? chapterTarget(state, next, mode)
    : undefined;
}
