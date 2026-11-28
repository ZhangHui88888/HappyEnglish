/**
 * Moving from a word session to another one: switching the mode or the chapter, practising the
 * wrong words again, the next chapter. Each opens a session that replaces this one in the
 * history (SPEC 6.9), so leaving the new one goes back to the book or the hub, not to this
 * session; the old run is released when the view leaves its route. Everything this session
 * still has to send (progress, a waiting mark, queued answers) is saved first, so the next
 * session is built on it. A chapter with an unfinished session opens that one (SPEC §7).
 */
import { ref, type Ref } from 'vue';
import {
  usePracticeNavigation,
  type WordSessionRequest,
} from 'src/composables/practice/shared/usePracticeNavigation';
import type { WordSessionMode, WordSessionState } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { buildSummary } from 'src/services/practice/sessions/word-session-progress';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import type { WordSessionController } from './word-session-controller';
import {
  againRequest,
  chapterRequest,
  modeRequest,
  nextChapterRequest,
} from './word-session-requests';

export interface SessionReplace {
  /** The next session is being opened. */
  busy: Ref<boolean>;
  /** Saves this session, then runs `open`; a failure goes to the error handler. */
  replaceWith: (open: () => Promise<void>) => void;
}

export interface WordSessionSwitch {
  busy: Ref<boolean>;
  switchMode: (mode: WordSessionMode) => void;
  /** Opens the chapter's unfinished session (`sessionId`) or starts a new one. */
  switchChapter: (chapterId: number, sessionId: number | undefined) => void;
  /** Practise the words answered wrong again (same kind + their keys). */
  practiseAgain: () => void;
  nextChapter: () => void;
}

/** Leaving a session for another one, once `save` is done; one at a time. */
export function useSessionReplace(
  save: () => Promise<void> | void,
  onError: (error: unknown) => void,
): SessionReplace {
  const busy = ref(false);
  return {
    busy,
    replaceWith: (open) => {
      if (busy.value) return;
      busy.value = true;
      Promise.resolve()
        .then(save)
        .then(open)
        .catch(onError)
        .finally(() => {
          busy.value = false;
        });
    },
  };
}

/** The same words in another mode, in a new session (also the walkman's mode switch). */
export function useModeSwitch(
  state: WordSessionState,
  replace: SessionReplace,
): (mode: WordSessionMode) => void {
  const navigation = usePracticeNavigation();
  const store = usePracticePreferencesStore();
  return (mode) => {
    const request = modeRequest(state, mode);
    if (!request) return;
    replace.replaceWith(async () => {
      await navigation.startWordSession(request, { replace: true });
      store.setLastWordMode(mode);
    });
  };
}

/** The unfinished session of the chapter a request starts, when the book lists one. */
async function unfinishedSession(request: WordSessionRequest): Promise<number | undefined> {
  if (request.bookId === undefined) return undefined;
  const { book } = await PracticeApi.getBook(request.bookId);
  return book.chapters.find((chapter) => chapter.id === request.chapterId)?.unfinishedSessionId;
}

export function useWordSessionSwitch(controller: WordSessionController): WordSessionSwitch {
  const navigation = usePracticeNavigation();
  const { core, learner } = controller;
  const mode = (): WordSessionMode => core.engine.value.mode;
  const replace = useSessionReplace(async () => {
    core.saveProgress();
    await learner.sendMarks();
    await core.reporter.flush();
  }, learner.showError);

  const start = (request: WordSessionRequest | undefined): void => {
    if (request) replace.replaceWith(() => navigation.startWordSession(request, { replace: true }));
  };
  const open = (sessionId: number): void =>
    replace.replaceWith(() =>
      Promise.resolve(navigation.openWordSession(sessionId, { replace: true })),
    );

  const wrongKeys = (): string[] =>
    buildSummary(core.engine.value).wrongWords.map(({ word }) => word.wordKey);

  function nextChapter(): void {
    const request = nextChapterRequest(core.state, mode());
    if (!request) return;
    replace.replaceWith(async () => {
      const sessionId = await unfinishedSession(request);
      if (sessionId === undefined) await navigation.startWordSession(request, { replace: true });
      else navigation.openWordSession(sessionId, { replace: true });
    });
  }

  return {
    busy: replace.busy,
    switchMode: useModeSwitch(core.state, replace),
    switchChapter: (chapterId, sessionId) =>
      sessionId === undefined
        ? start(chapterRequest(core.state, chapterId, mode()))
        : open(sessionId),
    practiseAgain: () => start(againRequest(core.state, wrongKeys(), mode())),
    nextChapter,
  };
}
