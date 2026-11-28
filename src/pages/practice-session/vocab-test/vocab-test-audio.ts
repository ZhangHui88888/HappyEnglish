/**
 * Sound of a listening vocabulary test: the word of a question plays once when the question
 * appears and again on demand, with the reader's accent (SPEC 6.10 for refused or failed plays).
 */
import { ref, type Ref } from 'vue';
import type { VocabTestQuestion } from 'src/models/practice-plan';
import {
  useSpeechPlayer,
  type SpeechResult,
} from 'src/composables/practice/sessions/useSpeechPlayer';
import { practiceSpeechUrl } from 'src/services/practice-api';
import { useReaderStore } from 'src/stores/reader';
import { isSpeechServiceDown } from 'src/services/practice/shared/speech-health';

/** `idle` before the first play, `playing` while one runs, then how the last play ended. */
export type VocabTestAudioStatus = 'idle' | 'playing' | Exclude<SpeechResult, 'cancelled'>;

export interface VocabTestAudio {
  status: Ref<VocabTestAudioStatus>;
  /** `practice.apiErrors` code of the last failed play. */
  errorCode: Ref<string>;
  /** The speech service reported that it is down (asked once per test). */
  speechDown: Ref<boolean>;
  play: (question: VocabTestQuestion) => Promise<void>;
  /** Plays a question that was not played automatically yet, so a remount does not replay. */
  autoPlay: (question: VocabTestQuestion, upcoming: readonly VocabTestQuestion[]) => void;
  checkSpeechService: () => Promise<void>;
}

/** Questions whose words are downloaded ahead, so that they start playing at once. */
const PREFETCHED_QUESTIONS = 3;

/** Must be called inside the run's effect scope: the player stops when the scope ends. */
export function createVocabTestAudio(): VocabTestAudio {
  const reader = useReaderStore();
  const player = useSpeechPlayer();
  const status = ref<VocabTestAudioStatus>('idle');
  const errorCode = ref('');
  const speechDown = ref(false);
  let autoPlayedId: number | null = null;

  const urlOf = (question: VocabTestQuestion): string =>
    practiceSpeechUrl(question.headword, reader.wordPronunciation);

  async function play(question: VocabTestQuestion): Promise<void> {
    status.value = 'playing';
    const result = await player.play(urlOf(question));
    // A newer play (the next question, a replay) owns the status now.
    if (result === 'cancelled') return;
    errorCode.value = player.lastErrorCode.value;
    status.value = result;
  }

  function autoPlay(question: VocabTestQuestion, upcoming: readonly VocabTestQuestion[]): void {
    if (autoPlayedId === question.id) return;
    autoPlayedId = question.id;
    void play(question);
    player.prefetch(upcoming.slice(0, PREFETCHED_QUESTIONS).map(urlOf));
  }

  async function checkSpeechService(): Promise<void> {
    speechDown.value = await isSpeechServiceDown();
  }

  return { status, errorCode, speechDown, play, autoPlay, checkSpeechService };
}
