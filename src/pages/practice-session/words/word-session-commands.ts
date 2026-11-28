/**
 * What the learner does in a running word session, as commands for buttons and shortcuts
 * (SPEC 6.9): typing with auto-submit, Enter, picking an option, "don't know", moving on, and
 * leaving a word whose audio cannot play. Every command counts as activity for the timer.
 */
import {
  dontKnow as judgeDontKnow,
  submitChoice,
  submitTyped,
} from 'src/services/practice/sessions/word-session-answers';
import {
  advance,
  skipWord,
  submitCorrection,
} from 'src/services/practice/sessions/word-session-flow';
import { matchesCurrentWord } from 'src/services/practice/sessions/word-session-progress';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import type { WordSessionCore } from './word-session-core';

export interface WordSessionCommands {
  /** The answer input changed: auto-submit as soon as it spells the word. */
  type: (value: string) => void;
  /** An input method started or ended composing; nothing is submitted meanwhile. */
  compose: (composing: boolean) => void;
  /** Enter: judge the typed answer, try a correction, or move on after a reveal. */
  submit: () => void;
  /** Picks the option at `index` (0-based) of a choice step. */
  choose: (index: number) => void;
  /** "Don't know" (also the eye button): a wrong answer that reveals the word. */
  dontKnow: () => void;
  /** ArrowDown: "don't know" while answering, otherwise on to the next step. */
  skipOrNext: () => void;
  next: () => void;
  /** Leaves the current word without an attempt (its audio cannot play). */
  skipWord: () => void;
}

export function createWordSessionCommands(core: WordSessionCore): WordSessionCommands {
  const store = usePracticePreferencesStore();
  const engine = () => core.engine.value;
  const phase = () => engine().current?.phase;

  function act(command: () => void): void {
    core.timer.markActive();
    command();
  }

  function submitNow(): void {
    if (core.composing.value) return;
    const current = phase();
    if (current === 'answering') core.apply(submitTyped(engine(), core.input.value));
    else if (current === 'correcting') core.apply(submitCorrection(engine(), core.input.value));
    else core.apply(advance(engine()));
  }

  function autoSubmit(): void {
    const typing = phase() === 'answering' || phase() === 'correcting';
    const enabled = store.preferences.answer.autoSubmit && !core.composing.value;
    if (typing && enabled && matchesCurrentWord(engine(), core.input.value)) submitNow();
  }

  return {
    type: (value) =>
      act(() => {
        core.input.value = value;
        core.sounds.key();
        autoSubmit();
      }),
    compose: (composing) =>
      act(() => {
        core.composing.value = composing;
        if (!composing) autoSubmit();
      }),
    submit: () => act(submitNow),
    choose: (index) => act(() => core.apply(submitChoice(engine(), index))),
    dontKnow: () => act(() => core.apply(judgeDontKnow(engine()))),
    skipOrNext: () =>
      act(() => core.apply(phase() === 'answering' ? judgeDontKnow(engine()) : advance(engine()))),
    next: () => act(() => core.apply(advance(engine()))),
    skipWord: () => act(() => core.apply(skipWord(engine()))),
  };
}
