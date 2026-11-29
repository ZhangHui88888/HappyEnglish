/**
 * Audio of a running word session (SPEC 6.9, 6.10): the word plays by itself when a dictation
 * or listen-choice step appears (play count and speed from the preferences), once after a
 * recall or read-choice answer and once more when a forced correction was typed right; replays,
 * the example sentence and the reveal panel's accents play on request. A refused autoplay or a failed load stays as the status the UI shows until
 * the next play. On entering an audio mode the speech service is checked once.
 */
import { ref, watch, type Ref } from 'vue';
import {
  useSpeechPlayer,
  type SpeechResult,
} from 'src/composables/practice/sessions/useSpeechPlayer';
import type { DictionaryAccent } from 'src/models/learning';
import type { PracticeWord, WordStepMode } from 'src/models/practice';
import { practiceSpeechUrl } from 'src/services/practice-api';
import {
  currentWord,
  isSessionComplete,
} from 'src/services/practice/sessions/word-session-progress';
import { wordOf } from 'src/services/practice/sessions/word-session-state';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';
import type { WordSessionCore } from './word-session-core';
import { isSpeechServiceDown } from 'src/services/practice/shared/speech-health';

export type WordAudioStatus = 'idle' | 'playing' | 'blocked' | 'error';

export interface WordSessionAudio {
  readonly status: Ref<WordAudioStatus>;
  /** `practice.apiErrors` code of the last failed load. */
  readonly errorCode: Ref<string>;
  /** The speech service said it is down when the session opened. */
  readonly ttsDown: Ref<boolean>;
  /**
   * Step serial of the last play started on the current step that finished (the word, a
   * replay or the example sentence): continuous dictation counts from it.
   */
  readonly endedSerial: Ref<number>;
  /** The current word once more. */
  replay: () => void;
  /** The example sentence of `word`, by default of the current word. */
  playExample: (word?: PracticeWord) => void;
  playWord: (word: PracticeWord, accent: DictionaryAccent) => void;
  /**
   * The step's word once more after another word played over it (the look at the previous
   * word ended): only for a step that plays by itself and still waits for its answer.
   */
  resume: () => void;
  /** Repeats the play that was blocked or failed (the tap on "enable sound"). */
  retry: () => void;
}

interface PlayRequest {
  text: string;
  accent: DictionaryAccent;
  times: number;
  /** The step it was started on: its end on that step starts the continuous countdown. */
  serial: number;
}

/** Steps that play their word when they appear; the others play it after the answer. */
const SELF_PLAYING_STEPS: ReadonlySet<WordStepMode> = new Set(['dictation', 'listen_choice']);
const AUDIO_MODES: ReadonlySet<string> = new Set(['smart', 'dictation', 'listen_choice']);
const PREFETCH_WORDS = 3;

export function createWordSessionAudio(core: WordSessionCore): WordSessionAudio {
  const store = usePracticePreferencesStore();
  const reader = useReaderStore();
  const player = useSpeechPlayer();
  const status = ref<WordAudioStatus>('idle');
  const errorCode = ref('');
  const ttsDown = ref(false);
  const endedSerial = ref(-1);
  let latest: PlayRequest | null = null;

  function settle(request: PlayRequest, result: SpeechResult): void {
    if (latest !== request) return;
    status.value = result === 'blocked' || result === 'error' ? result : 'idle';
    errorCode.value = result === 'error' ? player.lastErrorCode.value : '';
    if (result === 'ended' && request.serial === core.stepSerial.value) {
      endedSerial.value = request.serial;
    }
  }

  function play(request: PlayRequest | undefined): void {
    if (!request) return;
    latest = request;
    status.value = 'playing';
    const url = practiceSpeechUrl(request.text, request.accent);
    const options = { rate: store.preferences.answer.playRate, times: request.times };
    void player.play(url, options).then((result) => settle(request, result));
  }

  function request(text: string, accent: DictionaryAccent, times = 1): PlayRequest {
    return { text, accent, times, serial: core.stepSerial.value };
  }

  function stepWordRequest(times: number): PlayRequest | undefined {
    const word = currentWord(core.engine.value);
    return word && request(word.headword, reader.wordPronunciation, times);
  }

  function stop(): void {
    latest = null;
    player.stop();
    status.value = 'idle';
  }

  function prefetchUpcoming(): void {
    const engine = core.engine.value;
    const keys = [...new Set(engine.queue.map((item) => item.wordKey))].slice(0, PREFETCH_WORDS);
    const urls = keys.flatMap((key) => {
      const word = wordOf(engine, key);
      return word ? [practiceSpeechUrl(word.headword, reader.wordPronunciation)] : [];
    });
    if (urls.length > 0) player.prefetch(urls);
  }

  function onStep(): void {
    const step = core.engine.value.current?.item.step;
    if (step && SELF_PLAYING_STEPS.has(step)) {
      play(stepWordRequest(store.preferences.answer.playCount));
    } else {
      stop();
    }
    prefetchUpcoming();
  }

  function onAnswered(): void {
    const step = core.engine.value.current?.item.step;
    if (step && !SELF_PLAYING_STEPS.has(step)) play(stepWordRequest(1));
  }

  watch(core.stepSerial, onStep, { immediate: true });
  watch(
    () => core.engine.value.current?.phase,
    (phase, previous) => {
      if (previous === 'answering' && phase !== undefined && phase !== 'answering') onAnswered();
      // The word just corrected is heard once more before the learner moves on.
      if (phase === 'corrected') play(stepWordRequest(1));
    },
  );
  watch(
    () => isSessionComplete(core.engine.value),
    (complete) => {
      if (complete) stop();
    },
  );

  if (AUDIO_MODES.has(core.engine.value.mode) && !isSessionComplete(core.engine.value)) {
    void isSpeechServiceDown().then((down) => {
      ttsDown.value = down;
    });
  }

  return {
    status,
    errorCode,
    ttsDown,
    endedSerial,
    replay: () => play(stepWordRequest(1)),
    playExample: (word = currentWord(core.engine.value)) => {
      const example = word?.example;
      if (example) play(request(example.en, reader.wordPronunciation));
    },
    playWord: (word, accent) => {
      // Another word than the step's own (the previous word) never counts as "heard".
      const own = word.wordKey === currentWord(core.engine.value)?.wordKey;
      play({ ...request(word.headword, accent), serial: own ? core.stepSerial.value : -1 });
    },
    resume: () => {
      const current = core.engine.value.current;
      if (current?.phase === 'answering' && SELF_PLAYING_STEPS.has(current.item.step)) {
        play(stepWordRequest(1));
      }
    },
    retry: () => play(latest ?? stepWordRequest(1)),
  };
}
