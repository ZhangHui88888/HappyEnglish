/**
 * Audio of a drill run: plays an item's `spoken` text with the answer preferences (rate, play
 * count) and the reader's accent, keeps the outcome of the newest play, prefetches what comes next.
 */
import { ref, type Ref } from 'vue';
import type { ActiveTimer } from 'src/composables/practice/sessions/useActiveTimer';
import { useSpeechPlayer } from 'src/composables/practice/sessions/useSpeechPlayer';
import { practiceSpeechUrl } from 'src/services/practice-api';
import type { DrillItem } from 'src/services/practice/drills/drill-types';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';
import { isSpeechServiceDown } from 'src/services/practice/shared/speech-health';

/** Asks the speech service once whether it runs (SPEC 6.10); only a clear "no" is reported. */
export function checkSpeechService(onDown: () => void): void {
  void isSpeechServiceDown().then((down) => {
    if (down) onDown();
  });
}

/** `blocked`: autoplay was refused, a tap must play; `error`: the audio could not be loaded. */
export type DrillAudioState = 'idle' | 'playing' | 'blocked' | 'error';

export interface DrillAudio {
  state: Ref<DrillAudioState>;
  /** `practice.apiErrors` code of the last `error`; '' otherwise. */
  errorCode: Ref<string>;
  play: (item: DrillItem | undefined) => Promise<void>;
  stop: () => void;
  prefetch: (items: readonly DrillItem[]) => void;
}

/** Must run inside the run's effect scope (the player stops with it). */
export function useDrillAudio(timer: ActiveTimer): DrillAudio {
  const preferences = usePracticePreferencesStore();
  const reader = useReaderStore();
  const player = useSpeechPlayer();
  const state = ref<DrillAudioState>('idle');
  const errorCode = ref('');
  let latestPlay = 0;

  const urlOf = (item: DrillItem): string =>
    practiceSpeechUrl(item.spoken, reader.wordPronunciation);

  async function play(item: DrillItem | undefined): Promise<void> {
    if (!item) return;
    const call = ++latestPlay;
    state.value = 'playing';
    errorCode.value = '';
    timer.setPlaying(true);
    const { playRate, playCount } = preferences.preferences.answer;
    const result = await player.play(urlOf(item), { rate: playRate, times: playCount });
    // A newer play (or stop) took over: its own outcome is what counts.
    if (call !== latestPlay) return;
    timer.setPlaying(false);
    state.value = result === 'blocked' || result === 'error' ? result : 'idle';
    errorCode.value = result === 'error' ? player.lastErrorCode.value : '';
  }

  function stop(): void {
    latestPlay += 1;
    player.stop();
    timer.setPlaying(false);
    state.value = 'idle';
  }

  function prefetch(items: readonly DrillItem[]): void {
    player.prefetch(items.map(urlOf));
  }

  return { state, errorCode, play, stop, prefetch };
}
