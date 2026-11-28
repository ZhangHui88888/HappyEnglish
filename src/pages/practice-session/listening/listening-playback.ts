/**
 * Continuous playback of a listening run (SPEC 6.12): plays sentence after sentence with a
 * short pause, optionally repeating one sentence, and ends after the last one. A refused or
 * failed play pauses the playback (SPEC 6.10); so does stopping the audio from elsewhere (a
 * word lookup), and so does the end of the run's scope (the run was left).
 */
import { onScopeDispose, ref, type Ref } from 'vue';
import type { ListeningAudio } from './listening-audio';
import type { ListeningCore } from './listening-types';

/** Members are plain functions: destructuring them is safe. */
export interface ListeningPlayback {
  playing: Ref<boolean>;
  /** Repeat the current sentence instead of moving on. */
  loopOne: Ref<boolean>;
  showEnglish: Ref<boolean>;
  /** Plays from the current sentence on. */
  start: () => void;
  pause: () => void;
  toggle: () => void;
  /** Plays from the sentence at `index` on. */
  jump: (index: number) => void;
  /** Moves to the previous / next sentence; keeps playing when it was playing. */
  step: (delta: number) => void;
}

/** Silence between two sentences. */
export const SENTENCE_GAP_MS = 600;

export function createListeningPlayback(
  core: ListeningCore,
  audio: ListeningAudio,
  onEnd: () => void,
): ListeningPlayback {
  const playing = ref(false);
  const loopOne = ref(false);
  const showEnglish = ref(true);
  /** Increased by every start / pause: an older loop sees it changed and stops. */
  let generation = 0;
  /** Ends the pending pause between two sentences at once. */
  let endGap: (() => void) | undefined;

  function waitGap(): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => endGap?.(), SENTENCE_GAP_MS);
      endGap = () => {
        clearTimeout(timer);
        endGap = undefined;
        resolve();
      };
    });
  }

  /** Stops every running loop: the next check of an older loop sees a newer generation. */
  function invalidate(): void {
    generation += 1;
    endGap?.();
  }

  const isIndex = (index: number): boolean => index >= 0 && index < core.sentences.value.length;

  /** What plays after the sentence at `index` ended; -1 after the last one. */
  function following(index: number): number {
    if (loopOne.value) return index;
    return isIndex(index + 1) ? index + 1 : -1;
  }

  async function loop(own: number): Promise<void> {
    while (own === generation) {
      const index = core.cursor.value;
      const result = await audio.play();
      if (own !== generation) return;
      if (result !== 'ended') {
        playing.value = false;
        return;
      }
      const sentence = core.sentences.value[index];
      if (sentence) core.markHandled(sentence.id);
      const nextIndex = following(index);
      if (nextIndex < 0) {
        playing.value = false;
        onEnd();
        return;
      }
      await waitGap();
      if (own !== generation) return;
      core.cursor.value = nextIndex;
      audio.prefetchAfter(nextIndex);
    }
  }

  function start(): void {
    invalidate();
    playing.value = true;
    audio.prefetchAfter(core.cursor.value);
    void loop(generation);
  }

  function pause(): void {
    invalidate();
    playing.value = false;
    audio.stop();
  }

  function toggle(): void {
    if (playing.value) pause();
    else start();
  }

  function jump(index: number): void {
    if (!isIndex(index)) return;
    core.cursor.value = index;
    start();
  }

  function step(delta: number): void {
    const index = core.cursor.value + delta;
    if (!isIndex(index)) return;
    if (playing.value) {
      jump(index);
      return;
    }
    core.cursor.value = index;
    audio.stop();
  }

  onScopeDispose(pause);

  return { playing, loopOne, showEnglish, start, pause, toggle, jump, step };
}
