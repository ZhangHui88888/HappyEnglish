/**
 * Core of a running word session, created inside the run's detached effect scope (SPEC rule
 * 18): the engine, how each engine update is applied (attempts, feedback sounds, step changes,
 * completion), the periodic progress patch and the preference watchers. Words skipped without
 * an attempt go into the session meta right away, so a resumed run, its summary and the
 * server's `completedItems` agree.
 */
import { onScopeDispose, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue';
import { useActiveTimer, type ActiveTimer } from 'src/composables/practice/sessions/useActiveTimer';
import {
  useSessionReporter,
  type SessionReporter,
} from 'src/composables/practice/sessions/useSessionReporter';
import {
  useSoundEffects,
  type SoundEffects,
} from 'src/composables/practice/sessions/useSoundEffects';
import type { WordSessionState } from 'src/models/practice';
import type { SessionUpdate } from 'src/services/practice/sessions/session-outbox';
import {
  isSessionComplete,
  progressCounts,
  skippedWordKeys,
} from 'src/services/practice/sessions/word-session-progress';
import {
  updateSettings,
  wordSessionSettings,
} from 'src/services/practice/sessions/word-session-state';
import type {
  WordSessionEngine,
  WordSessionUpdate,
} from 'src/services/practice/sessions/word-session-types';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { SKIPPED_WORDS_META, resumedEngine } from './word-session-resume';

/** `saving` from the last step until the final flush and patch are out, then `done`. */
export type WordFinishState = 'running' | 'saving' | 'done';

export interface WordSessionCore {
  readonly state: WordSessionState;
  readonly engine: ShallowRef<WordSessionEngine>;
  /** Raised each time another step becomes current (audio, pacing and focus follow it). */
  readonly stepSerial: Ref<number>;
  /** Text of the answer input. */
  readonly input: Ref<string>;
  /** Raised each time the answer input starts empty again (a new step or a new try). */
  readonly inputSerial: Ref<number>;
  /** An input method is composing text in the answer input. */
  readonly composing: Ref<boolean>;
  readonly finish: Ref<WordFinishState>;
  /** Active time of the whole session; set when it is done. */
  readonly elapsedMs: Ref<number>;
  readonly reporter: SessionReporter;
  readonly timer: ActiveTimer;
  readonly sounds: SoundEffects;
  /** Applies an engine update: new engine, queued attempts, sounds, step change, completion. */
  apply: (update: WordSessionUpdate) => void;
  /** Sends the queued attempts and the progress made so far. */
  saveProgress: () => void;
  /** Work the completion waits for after the final flush (mastery still to be sent). */
  beforeCompletion: (work: () => Promise<void>) => void;
}

const PROGRESS_INTERVAL_MS = 30_000;

export function createWordSessionCore(state: WordSessionState): WordSessionCore {
  const store = usePracticePreferencesStore();
  const reporter = useSessionReporter(state.session.id);
  const timer = useActiveTimer();
  const sounds = useSoundEffects();
  const engine = shallowRef(resumedEngine(state, wordSessionSettings(store.preferences)));
  const stepSerial = ref(0);
  const input = ref('');
  const inputSerial = ref(0);
  const composing = ref(false);
  const finish = ref<WordFinishState>('running');
  const elapsedMs = ref(state.session.activeMs);
  const completionWork: Array<() => Promise<void>> = [];
  let patchedCounts = '';
  /** The skipped words the server knows about (those of the meta it sent). */
  let patchedSkipped = skippedWordKeys(engine.value).join('\n');

  /** The skipped words when they changed since they were last sent. */
  function skippedMeta(): Pick<SessionUpdate, 'meta'> {
    const keys = skippedWordKeys(engine.value);
    const signature = keys.join('\n');
    if (signature === patchedSkipped) return {};
    patchedSkipped = signature;
    return { meta: { [SKIPPED_WORDS_META]: keys } };
  }

  async function complete(): Promise<void> {
    if (finish.value !== 'running') return;
    finish.value = 'saving';
    if (!state.session.isCompleted) {
      sounds.complete();
      await reporter.flush();
      for (const work of completionWork) await work();
      await reporter.patch({
        ...progressCounts(engine.value),
        ...skippedMeta(),
        activeMsDelta: timer.takeDelta(),
        isCompleted: true,
      });
    }
    elapsedMs.value = state.session.activeMs + timer.totalMs.value;
    finish.value = 'done';
  }

  function react(update: WordSessionUpdate): void {
    const { event } = update;
    if (event === 'correct') sounds.correct();
    if (event === 'wrong') sounds.wrong();
    if (event === 'moved') stepSerial.value += 1;
    const correcting = event === 'wrong' && update.engine.current?.phase === 'correcting';
    if (event !== 'moved' && event !== 'retry' && !correcting) return;
    input.value = '';
    inputSerial.value += 1;
  }

  /** Counters, active time and skipped words when something changed since the last patch. */
  function progressUpdate(): SessionUpdate | undefined {
    const counts = progressCounts(engine.value);
    const signature = JSON.stringify(counts);
    const activeMsDelta = timer.takeDelta();
    const skipped = skippedMeta();
    if (activeMsDelta === 0 && signature === patchedCounts && !skipped.meta) return undefined;
    patchedCounts = signature;
    return { ...counts, ...(activeMsDelta > 0 ? { activeMsDelta } : {}), ...skipped };
  }

  function saveProgress(): void {
    const update = finish.value === 'running' ? progressUpdate() : undefined;
    void (update ? reporter.patch(update) : reporter.flush());
  }

  function apply(update: WordSessionUpdate): void {
    if (update.event === 'ignored') return;
    const skippedBefore = skippedWordKeys(engine.value).length;
    engine.value = update.engine;
    for (const attempt of update.attempts) reporter.queueAttempt(attempt);
    react(update);
    if (isSessionComplete(update.engine)) void complete();
    else if (skippedWordKeys(update.engine).length !== skippedBefore) saveProgress();
  }

  // A session that is complete already (completed earlier, or every word marked known) goes
  // to its summary; a session completed earlier never sends running progress again.
  if (isSessionComplete(engine.value)) void complete();

  watch(
    () => JSON.stringify(wordSessionSettings(store.preferences)),
    () => {
      engine.value = updateSettings(engine.value, wordSessionSettings(store.preferences));
    },
  );

  // Study mode keeps the session out of the chapter statistics (SPEC 6.8, 6.9).
  let studyMarked = state.session.meta.studyMode === true;
  watch(
    () => store.preferences.display.studyMode,
    (studyMode) => {
      if (!studyMode || studyMarked || finish.value !== 'running') return;
      studyMarked = true;
      void reporter.patch({ meta: { studyMode: true } });
    },
    { immediate: true },
  );

  const interval = setInterval(saveProgress, PROGRESS_INTERVAL_MS);
  onScopeDispose(() => clearInterval(interval));

  return {
    state,
    engine,
    stepSerial,
    input,
    inputSerial,
    composing,
    finish,
    elapsedMs,
    reporter,
    timer,
    sounds,
    apply,
    saveProgress,
    beforeCompletion: (work) => {
      completionWork.push(work);
    },
  };
}
