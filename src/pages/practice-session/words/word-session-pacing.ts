/**
 * Automatic moves of a running word session (SPEC 6.9): a right answer stays revealed for
 * 0.8 s (after its word finished playing); in continuous dictation the typed answer is
 * submitted N seconds after the word finished playing (never while an input method is still
 * composing) and a wrong one stays revealed for 2 s; under forced correction with "keep the
 * answer visible" off the answer hides after 2 s. Blocked or failed audio pauses the moves
 * that wait for audio (SPEC 6.10). Every move also waits while an overlay holds the session or
 * the page is hidden, and starts its whole wait again afterwards.
 */
import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue';
import { submitTyped } from 'src/services/practice/sessions/word-session-answers';
import { advance } from 'src/services/practice/sessions/word-session-flow';
import { effectiveRules } from 'src/services/practice/sessions/word-session-state';
import type { CurrentStep } from 'src/services/practice/sessions/word-session-types';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import type { WordSessionAudio } from './word-session-audio';
import type { WordSessionCore } from './word-session-core';

export interface WordSessionPacing {
  /** Forced correction with "keep the answer visible" off, after the 2 s: the answer is hidden. */
  readonly answerHidden: Ref<boolean>;
  /**
   * Holds every automatic move while `held` is true (an overlay above the session). Call it
   * in the setup of the component that owns the overlay: the hold ends with that component.
   */
  holdWhile: (held: Readonly<Ref<boolean>>) => void;
}

const RIGHT_REVEAL_MS = 800;
const WRONG_REVEAL_MS = 2000;
const HIDE_ANSWER_MS = 2000;
const MS_PER_SECOND = 1000;

interface PendingMove {
  delay: number;
  run: () => void;
}

const isPageHidden = (): boolean => document.visibilityState === 'hidden';

/** True while the page is hidden; follows `visibilitychange` until the calling scope ends. */
function usePageHidden(): Ref<boolean> {
  const hidden = ref(isPageHidden());
  const update = (): void => {
    hidden.value = isPageHidden();
  };
  document.addEventListener('visibilitychange', update);
  onScopeDispose(() => document.removeEventListener('visibilitychange', update));
  return hidden;
}

export function createWordSessionPacing(
  core: WordSessionCore,
  audio: WordSessionAudio,
): WordSessionPacing {
  const store = usePracticePreferencesStore();
  const answerHidden = ref(false);
  const hidden = usePageHidden();
  const holds = shallowRef<ReadonlyArray<Readonly<Ref<boolean>>>>([]);
  const paused = computed(() => hidden.value || holds.value.some((held) => held.value));
  let timer: ReturnType<typeof setTimeout> | undefined;
  let shownStep = '';

  const moveOn = (): void => core.apply(advance(core.engine.value));
  const submitAnswer = (): void => core.apply(submitTyped(core.engine.value, core.input.value));
  const hideAnswer = (): void => {
    answerHidden.value = true;
  };

  function continuousMove(current: CurrentStep): PendingMove | undefined {
    if (!effectiveRules(core.engine.value).continuous || audio.status.value !== 'idle') {
      return undefined;
    }
    if (current.phase === 'wrong') return { delay: WRONG_REVEAL_MS, run: moveOn };
    const heard =
      current.phase === 'answering' && audio.endedSerial.value === core.stepSerial.value;
    const gap = store.preferences.answer.continuousGapSeconds * MS_PER_SECOND;
    return heard && !core.composing.value ? { delay: gap, run: submitAnswer } : undefined;
  }

  function pendingMove(current: CurrentStep): PendingMove | undefined {
    if (current.phase === 'correct') {
      return audio.status.value === 'playing' ? undefined : { delay: RIGHT_REVEAL_MS, run: moveOn };
    }
    if (current.phase === 'correcting') {
      const keep = store.preferences.answer.keepAnswerVisible || answerHidden.value;
      return keep ? undefined : { delay: HIDE_ANSWER_MS, run: hideAnswer };
    }
    return continuousMove(current);
  }

  /** A new step, phase or correction try shows the answer again; a hold alone does not. */
  function noteStep(current: CurrentStep | null): void {
    const step = `${core.stepSerial.value}|${current?.phase}|${current?.correctionTries}`;
    if (step === shownStep) return;
    shownStep = step;
    answerHidden.value = false;
  }

  function schedule(): void {
    clearTimeout(timer);
    const current = core.engine.value.current;
    noteStep(current);
    const pending = current && !paused.value ? pendingMove(current) : undefined;
    if (pending) timer = setTimeout(pending.run, pending.delay);
  }

  watch(
    () => {
      const current = core.engine.value.current;
      return [
        core.stepSerial.value,
        current?.phase,
        current?.correctionTries,
        audio.endedSerial.value,
        audio.status.value,
        core.composing.value,
        paused.value,
      ].join('|');
    },
    schedule,
    { immediate: true },
  );
  onScopeDispose(() => clearTimeout(timer));

  function holdWhile(held: Readonly<Ref<boolean>>): void {
    holds.value = [...holds.value, held];
    if (!getCurrentScope()) return;
    onScopeDispose(() => {
      holds.value = holds.value.filter((other) => other !== held);
    });
  }

  return { answerHidden, holdWhile };
}
