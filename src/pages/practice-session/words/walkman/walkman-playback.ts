/**
 * The walkman's playback loop (SPEC 6.9 / 6.10): plays the current word N times at the chosen
 * speed, waits the gap, moves on, and stops at the end of the list (or starts over when it
 * loops). `blocked` and `error` stop the loop until the learner resumes it. Moving to another
 * word keeps the loop's state: playing goes on playing, paused stays paused.
 */
import { ref, type Ref } from 'vue';
import type { SpeechPlayer, SpeechResult } from 'src/composables/practice/sessions/useSpeechPlayer';
import type { PracticeWord } from 'src/models/practice';

/**
 * - `playing`: the word's audio is playing; `waiting`: the gap before the next word.
 * - `paused`: stopped by the learner (or by moving while stopped).
 * - `blocked` / `error`: the audio was refused / failed; the loop waits for a resume.
 * - `finished`: the last word was passed and the list does not loop.
 */
export type WalkmanStatus = 'playing' | 'waiting' | 'paused' | 'blocked' | 'error' | 'finished';

export interface WalkmanSettings {
  rate: number;
  times: number;
  gapMs: number;
  loop: boolean;
}

export interface WalkmanPlaybackOptions {
  words: readonly PracticeWord[];
  player: Pick<SpeechPlayer, 'play' | 'stop' | 'prefetch' | 'lastErrorCode'>;
  urlOf: (word: PracticeWord) => string;
  /** Read at the moment they are needed, so preference changes apply to the next word. */
  settings: () => WalkmanSettings;
  startIndex: number;
  /** The first `count` words have been played or skipped. */
  onPassed: (count: number) => void;
  /** The last word was passed; once per pass through the list. */
  onEnd: () => void;
}

export interface WalkmanPlayback {
  index: Ref<number>;
  status: Ref<WalkmanStatus>;
  /** Code of the last failed play (a `practice.apiErrors` key), `''` otherwise. */
  errorCode: Ref<string>;
  start: () => void;
  togglePause: () => void;
  previous: () => void;
  next: () => void;
  restart: () => void;
  stop: () => void;
}

const PREFETCH_AHEAD = 3;

export function createWalkmanPlayback(options: WalkmanPlaybackOptions): WalkmanPlayback {
  const { words, player } = options;
  const lastIndex = words.length - 1;
  const index = ref(Math.min(Math.max(options.startIndex, 0), Math.max(lastIndex, 0)));
  const status = ref<WalkmanStatus>(words.length > 0 ? 'paused' : 'finished');
  const errorCode = ref('');
  /** Bumped by every command: results of plays and gaps started before it are ignored. */
  let generation = 0;
  let gapTimer: ReturnType<typeof setTimeout> | undefined;

  const running = (): boolean => status.value === 'playing' || status.value === 'waiting';

  function invalidate(): number {
    generation += 1;
    clearTimeout(gapTimer);
    return generation;
  }

  function halt(next: WalkmanStatus): void {
    invalidate();
    player.stop();
    status.value = next;
  }

  function settle(result: SpeechResult, mine: number): void {
    if (mine !== generation || result === 'cancelled') return;
    if (result === 'ended') {
      status.value = 'waiting';
      gapTimer = setTimeout(() => {
        if (mine === generation) next();
      }, options.settings().gapMs);
      return;
    }
    errorCode.value = result === 'error' ? player.lastErrorCode.value : '';
    status.value = result;
  }

  function playCurrent(): void {
    const word = words[index.value];
    if (!word) return;
    const mine = invalidate();
    const { rate, times } = options.settings();
    status.value = 'playing';
    errorCode.value = '';
    const upcoming = words.slice(index.value + 1, index.value + 1 + PREFETCH_AHEAD);
    player.prefetch(upcoming.map(options.urlOf));
    void player.play(options.urlOf(word), { rate, times }).then((result) => settle(result, mine));
  }

  function moveTo(target: number): void {
    const keepPlaying = running();
    index.value = target;
    if (keepPlaying) playCurrent();
    else halt('paused');
  }

  function next(): void {
    if (status.value === 'finished') return;
    options.onPassed(index.value + 1);
    if (index.value < lastIndex) {
      moveTo(index.value + 1);
      return;
    }
    options.onEnd();
    if (options.settings().loop) moveTo(0);
    else halt('finished');
  }

  function restart(): void {
    index.value = 0;
    playCurrent();
  }

  function togglePause(): void {
    if (running()) halt('paused');
    else if (status.value === 'finished') restart();
    else playCurrent();
  }

  return {
    index,
    status,
    errorCode,
    start: playCurrent,
    togglePause,
    previous: () => moveTo(Math.max(index.value - 1, 0)),
    next,
    restart,
    stop: () => halt(status.value === 'finished' ? 'finished' : 'paused'),
  };
}
