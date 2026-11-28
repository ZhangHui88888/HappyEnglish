/**
 * Plays practice audio (word pronunciations, sentences) on one `HTMLAudioElement` per player,
 * N times at a playback rate, and says how each play ended (SPEC 6.10).
 */
import { onScopeDispose, ref, type Ref } from 'vue';
import { PRACTICE_ERROR_CODES } from 'src/services/practice-error';
import { createSpeechPrefetcher } from './speech-prefetch';

/**
 * - `ended`: played every time.
 * - `cancelled`: `stop()`, a newer `play()`, or the browser aborted the play.
 * - `blocked`: autoplay was refused (no user gesture yet); a tap must replay.
 * - `error`: the audio could not be loaded; `lastErrorCode` says why.
 */
export type SpeechResult = 'ended' | 'cancelled' | 'blocked' | 'error';

export interface SpeechPlayOptions {
  /** Playback rate, default 1 (speed preference 0.5–1.5). */
  rate?: number;
  /** How many times to play, default 1. */
  times?: number;
  /** Pause between two plays in ms, default 500. */
  gapMs?: number;
}

/** Members are plain functions: destructuring them is safe. */
export interface SpeechPlayer {
  /** Plays `url`; a newer `play()` or `stop()` resolves the pending one as `cancelled`. */
  play: (url: string, options?: SpeechPlayOptions) => Promise<SpeechResult>;
  /** Stops playing and prefetching. */
  stop: () => void;
  /** Downloads the first three `urls` one after another so that playing them starts at once. */
  prefetch: (urls: string[]) => void;
  /** True from `play()` until it resolves, gaps between repeats included. */
  isPlaying: Ref<boolean>;
  /** Code of the last `error` (a `practice.apiErrors` key); `''` after any other result. */
  lastErrorCode: Ref<string>;
}

const DEFAULT_GAP_MS = 500;
const FALLBACK_ERROR_CODE = 'tts_unavailable';

interface Playback {
  url: string;
  /** Plays left after the running one. */
  remaining: number;
  gapMs: number;
  failing: boolean;
  resolve: (result: SpeechResult) => void;
}

const errorName = (error: unknown): unknown => (error as { name?: unknown } | null)?.name;

const positive = (value: number | undefined, fallback: number): number =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;

/**
 * Why the audio URL could not be played: the `code` of the JSON error it answers with
 * (`tts_unavailable` when an error has no known code); `unknown` when it answers with the audio
 * itself (the browser failed to play it); `network` when no answer comes.
 */
async function fetchErrorCode(url: string, signal: AbortSignal): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch {
    return 'network';
  }
  if (response.ok) return 'unknown';
  try {
    const code = ((await response.json()) as { code?: unknown } | null)?.code;
    return typeof code === 'string' && PRACTICE_ERROR_CODES.includes(code)
      ? code
      : FALLBACK_ERROR_CODE;
  } catch {
    // An error answer without a JSON body: a proxy in front of the speech service failed.
    return FALLBACK_ERROR_CODE;
  }
}

export function useSpeechPlayer(
  options: { createAudio?: () => HTMLAudioElement } = {},
): SpeechPlayer {
  const createAudio = options.createAudio ?? (() => new Audio());
  const isPlaying = ref(false);
  const lastErrorCode = ref('');
  const prefetcher = createSpeechPrefetcher();
  let audio: HTMLAudioElement | null = null;
  let playback: Playback | null = null;
  let gapTimer: ReturnType<typeof setTimeout> | undefined;
  let lookup: AbortController | null = null;
  /** The owning scope ended: nothing plays or loads any more. */
  let disposed = false;

  function finish(current: Playback, result: SpeechResult): void {
    if (playback !== current) return;
    playback = null;
    clearTimeout(gapTimer);
    lookup?.abort();
    isPlaying.value = false;
    current.resolve(result);
  }

  async function fail(current: Playback): Promise<void> {
    if (playback !== current || current.failing) return;
    current.failing = true;
    const controller = new AbortController();
    lookup = controller;
    const code = await fetchErrorCode(current.url, controller.signal);
    if (lookup === controller) lookup = null;
    if (playback !== current) return;
    lastErrorCode.value = code;
    finish(current, 'error');
  }

  function start(media: HTMLAudioElement, current: Playback): void {
    Promise.resolve(media.play()).catch((error: unknown) => {
      const name = errorName(error);
      if (name === 'NotAllowedError') finish(current, 'blocked');
      else if (name === 'AbortError') finish(current, 'cancelled');
      else void fail(current);
    });
  }

  function onEnded(): void {
    const current = playback;
    const media = audio;
    if (!current || !media) return;
    if (current.remaining <= 0) {
      finish(current, 'ended');
      return;
    }
    current.remaining -= 1;
    gapTimer = setTimeout(() => {
      if (playback !== current) return;
      media.currentTime = 0;
      start(media, current);
    }, current.gapMs);
  }

  function onMediaError(): void {
    if (playback) void fail(playback);
  }

  function element(): HTMLAudioElement {
    if (audio) return audio;
    audio = createAudio();
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onMediaError);
    return audio;
  }

  function play(url: string, playOptions: SpeechPlayOptions = {}): Promise<SpeechResult> {
    if (disposed) return Promise.resolve('cancelled');
    if (playback) finish(playback, 'cancelled');
    lastErrorCode.value = '';
    const media = element();
    const rate = positive(playOptions.rate, 1);
    return new Promise<SpeechResult>((resolve) => {
      const current: Playback = {
        url,
        remaining: Math.floor(positive(playOptions.times, 1)) - 1,
        gapMs: Math.max(0, playOptions.gapMs ?? DEFAULT_GAP_MS),
        failing: false,
        resolve,
      };
      playback = current;
      isPlaying.value = true;
      // Assigning `src` resets `playbackRate` to `defaultPlaybackRate`: set both afterwards.
      media.src = url;
      media.defaultPlaybackRate = rate;
      media.playbackRate = rate;
      start(media, current);
    });
  }

  function stop(): void {
    if (playback) finish(playback, 'cancelled');
    prefetcher.stop();
    audio?.pause();
  }

  /** Loads the next words ahead of time, unless the owning scope ended. */
  function prefetch(urls: string[]): void {
    if (!disposed) prefetcher.prefetch(urls);
  }

  onScopeDispose(() => {
    disposed = true;
    stop();
    if (!audio) return;
    audio.removeEventListener('ended', onEnded);
    audio.removeEventListener('error', onMediaError);
    audio.removeAttribute('src');
    audio.load();
    audio = null;
  });

  return { play, stop, prefetch, isPlaying, lastErrorCode };
}
