/** What the step area shows for the current step of a running word session. */
import { computed, type ComputedRef } from 'vue';
import type { DictionaryAccent } from 'src/models/learning';
import type { PracticeWord, WordSessionMode } from 'src/models/practice';
import type { PracticeDisplayPreferences } from 'src/models/practice-preferences';
import { isChoiceStep } from 'src/services/practice/sessions/word-answer';
import {
  currentWord,
  previousEntry,
  type PreviousEntry,
} from 'src/services/practice/sessions/word-session-progress';
import { effectiveRules } from 'src/services/practice/sessions/word-session-state';
import type { CurrentStep } from 'src/services/practice/sessions/word-session-types';
import { SMART_ROUND_SIZE } from 'src/services/practice/sessions/word-steps';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';
import type { WordSessionController } from './word-session-controller';

/** Offered while the speech service is down: the modes that work without audio. */
const SILENT_MODES: readonly WordSessionMode[] = ['recall', 'read_choice'];

export interface WordStepView {
  /** The current word and step; `undefined` once the session is complete. */
  step: ComputedRef<{ word: PracticeWord; current: CurrentStep } | undefined>;
  isChoice: ComputedRef<boolean>;
  display: ComputedRef<PracticeDisplayPreferences>;
  accent: ComputedRef<DictionaryAccent>;
  /** Smart mode: the round of the current word. */
  round: ComputedRef<{ current: number; total: number } | undefined>;
  previous: ComputedRef<PreviousEntry | undefined>;
  studyMode: ComputedRef<boolean>;
  /** Seconds continuous dictation waits after the audio; 0 when it is not in force. */
  continuousSeconds: ComputedRef<number>;
  silentModes: ComputedRef<readonly WordSessionMode[]>;
  /** Changes whenever the answer input starts empty again: it takes the focus. */
  focusKey: ComputedRef<string>;
}

export function useWordStepView(controller: WordSessionController): WordStepView {
  const store = usePracticePreferencesStore();
  const reader = useReaderStore();
  const { core, audio } = controller;

  const step = computed(() => {
    const engine = core.engine.value;
    const word = currentWord(engine);
    return word && engine.current ? { word, current: engine.current } : undefined;
  });

  const round = computed(() => {
    const engine = core.engine.value;
    const wordKey = engine.current?.item.wordKey;
    if (engine.mode !== 'smart' || wordKey === undefined) return undefined;
    const index = engine.words.findIndex((word) => word.wordKey === wordKey);
    return {
      current: Math.floor(Math.max(index, 0) / SMART_ROUND_SIZE) + 1,
      total: Math.ceil(engine.words.length / SMART_ROUND_SIZE),
    };
  });

  return {
    step,
    isChoice: computed(() => (step.value ? isChoiceStep(step.value.current.item.step) : false)),
    display: computed(() => store.preferences.display),
    accent: computed(() => reader.wordPronunciation),
    round,
    previous: computed(() => previousEntry(core.engine.value)),
    studyMode: computed(() => effectiveRules(core.engine.value).studyMode),
    continuousSeconds: computed(() =>
      effectiveRules(core.engine.value).continuous
        ? store.preferences.answer.continuousGapSeconds
        : 0,
    ),
    silentModes: computed(() => (audio.ttsDown.value ? SILENT_MODES : [])),
    focusKey: computed(() => String(core.inputSerial.value)),
  };
}
