/**
 * Sentence audio of a listening run (SPEC 6.10 / 6.12): the current sentence at the normal or
 * the slow rate of the listening preferences, in the reader's accent; the next sentences are
 * prefetched. A refused autoplay (`blocked`) or a failed load (`error`) is kept as the run's
 * audio issue until the next play or stop. The speech service is checked once per run. Once the
 * run's scope is gone nothing plays or downloads any more (a late continuation of a left run).
 */
import { onScopeDispose, ref, watch, type Ref } from 'vue';
import type { ActiveTimer } from 'src/composables/practice/sessions/useActiveTimer';
import {
  useSpeechPlayer,
  type SpeechResult,
} from 'src/composables/practice/sessions/useSpeechPlayer';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';
import { isSpeechServiceDown } from 'src/services/practice/shared/speech-health';
import type { ListeningCore } from './listening-types';

export type ListeningAudioIssue = 'blocked' | 'error';

/** Members are plain functions: destructuring them is safe. */
export interface ListeningAudio {
  isPlaying: Ref<boolean>;
  issue: Ref<ListeningAudioIssue | null>;
  /** `practice.apiErrors` code of the last `error`. */
  errorCode: Ref<string>;
  /** `GET /api/tts/health` answered "not ok". */
  ttsDown: Ref<boolean>;
  /** Plays the current sentence once. */
  play: (options?: { slow?: boolean }) => Promise<SpeechResult>;
  /** Stops a playing sentence, otherwise plays it. */
  toggle: () => void;
  stop: () => void;
  /** Downloads the audio of the sentences after `index`. */
  prefetchAfter: (index: number) => void;
}

const PREFETCH_AHEAD = 3;

export function createListeningAudio(core: ListeningCore, timer: ActiveTimer): ListeningAudio {
  const player = useSpeechPlayer();
  const store = usePracticePreferencesStore();
  const reader = useReaderStore();
  const issue = ref<ListeningAudioIssue | null>(null);
  const ttsDown = ref(false);
  let disposed = false;

  const urlOf = (sentenceId: number): string =>
    PracticeListeningApi.sentenceAudioUrl(sentenceId, reader.wordPronunciation);

  // Listening is study time, hidden page or not.
  watch(player.isPlaying, (playing) => timer.setPlaying(playing), { flush: 'sync' });

  async function play(options: { slow?: boolean } = {}): Promise<SpeechResult> {
    const sentence = core.current.value;
    if (!sentence || disposed) return 'cancelled';
    issue.value = null;
    const { playRate, slowRate } = store.preferences.listening;
    const result = await player.play(urlOf(sentence.id), {
      rate: options.slow ? slowRate : playRate,
    });
    if (result === 'blocked' || result === 'error') issue.value = result;
    return result;
  }

  function stop(): void {
    issue.value = null;
    player.stop();
  }

  function toggle(): void {
    if (player.isPlaying.value) stop();
    else void play();
  }

  function prefetchAfter(index: number): void {
    if (disposed) return;
    const upcoming = core.sentences.value.slice(index + 1, index + 1 + PREFETCH_AHEAD);
    player.prefetch(upcoming.map((sentence) => urlOf(sentence.id)));
  }

  void isSpeechServiceDown().then((down) => {
    ttsDown.value = down;
  });
  // The player stops itself with the scope; a late play must not start a new element.
  onScopeDispose(() => {
    disposed = true;
  });

  return {
    isPlaying: player.isPlaying,
    issue,
    errorCode: player.lastErrorCode,
    ttsDown,
    play,
    toggle,
    stop,
    prefetchAfter,
  };
}
