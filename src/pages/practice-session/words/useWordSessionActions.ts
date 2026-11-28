/**
 * The `word` shortcuts (SPEC 6.11), bound while the session screen is mounted, and the actions
 * they share with the visible buttons: display toggles, panels, the current word's save and
 * mark-known. Every action also exists as a button (touch devices have no keyboard).
 */
import { inject, provide, shallowRef, type InjectionKey, type Ref, type ShallowRef } from 'vue';
import { usePracticeShortcuts } from 'src/composables/practice/sessions/usePracticeShortcuts';
import type { PracticeWord } from 'src/models/practice';
import type { PracticeDisplayPreferences } from 'src/models/practice-preferences';
import { currentWord } from 'src/services/practice/sessions/word-session-progress';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import type { WordSessionController } from './word-session-controller';

export type WordDisplayToggle = keyof Pick<
  PracticeDisplayPreferences,
  'showExample' | 'showPhonetic'
>;

export interface WordSessionPanels {
  /** The word-list drawer. */
  list: Ref<boolean>;
  /** The read-only panel of the previous word. */
  previous: Ref<boolean>;
}

export interface WordSessionActions {
  toggleDisplay: (field: WordDisplayToggle) => void;
  togglePanel: (panel: keyof WordSessionPanels) => void;
  markCurrentKnown: () => void;
  toggleCurrentFavorite: () => void;
  /** The answer input of the current typed step; `null` otherwise. */
  answerInput: Readonly<ShallowRef<HTMLElement | null>>;
}

/** The answer input element: shortcuts treat keys typed there differently (SPEC 6.11). */
const ANSWER_INPUT: InjectionKey<ShallowRef<HTMLElement | null>> = Symbol('word-answer-input');

/** For the answer input component: the slot to register its element in. */
export function injectAnswerInput(): ShallowRef<HTMLElement | null> {
  return inject(ANSWER_INPUT, () => shallowRef<HTMLElement | null>(null), true);
}

export function useWordSessionActions(
  controller: WordSessionController,
  panels: WordSessionPanels,
  enabled: Ref<boolean>,
): WordSessionActions {
  const store = usePracticePreferencesStore();
  const { core, audio, commands, learner } = controller;
  const answerInput = shallowRef<HTMLElement | null>(null);
  provide(ANSWER_INPUT, answerInput);

  const forCurrentWord = (action: (word: PracticeWord) => void) => (): void => {
    const word = currentWord(core.engine.value);
    if (word) action(word);
  };

  const actions: WordSessionActions = {
    toggleDisplay: (field) => {
      const patch: Partial<PracticeDisplayPreferences> = {};
      patch[field] = !store.preferences.display[field];
      store.update('display', patch);
    },
    togglePanel: (panel) => {
      panels[panel].value = !panels[panel].value;
    },
    markCurrentKnown: forCurrentWord(learner.toggleKnown),
    toggleCurrentFavorite: forCurrentWord(learner.toggleFavorite),
    answerInput,
  };

  /** Shortcuts that do not go through a command still count as activity. */
  const active = (action: () => void) => (): void => {
    core.timer.markActive();
    action();
  };

  usePracticeShortcuts(
    'word',
    {
      'word.replay': active(audio.replay),
      'word.playExample': active(audio.playExample),
      'word.previous': active(() => actions.togglePanel('previous')),
      'word.skip': commands.skipOrNext,
      'word.submit': commands.submit,
      'word.markKnown': active(actions.markCurrentKnown),
      'word.favorite': active(actions.toggleCurrentFavorite),
      'word.toggleList': active(() => actions.togglePanel('list')),
      'word.toggleExample': active(() => actions.toggleDisplay('showExample')),
      'word.togglePhonetic': active(() => actions.toggleDisplay('showPhonetic')),
      'word.reveal': commands.dontKnow,
      'word.choice1': () => commands.choose(0),
      'word.choice2': () => commands.choose(1),
      'word.choice3': () => commands.choose(2),
      'word.choice4': () => commands.choose(3),
      'word.dontKnow': commands.dontKnow,
    },
    { enabled, answerInput },
  );

  return actions;
}
