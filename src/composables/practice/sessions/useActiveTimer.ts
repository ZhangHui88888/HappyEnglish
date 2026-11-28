/**
 * Active study time of a session (SPEC 6.6): time counts while the page is visible and there
 * was input in the last 60 seconds, or while the session's audio plays (walkman, playback),
 * hidden page or not. Creating the timer counts as input (the session was just opened).
 *
 * A span in which the page could not run is never counted: the timer ticks every second, so a
 * longer stretch between two readings of the event loop's own clock means it was frozen (a
 * suspended machine, a frozen tab), and a wall clock that ran far ahead of it means the same
 * on systems whose monotonic clock stops during sleep (or a changed system clock).
 */
import { onScopeDispose, ref, type Ref } from 'vue';

/** Members are plain functions: destructuring them is safe. */
export interface ActiveTimer {
  /** Records input (a key, a click, an answer) at this moment; the view calls it. */
  markActive: () => void;
  /** Audio of the session started or stopped playing. */
  setPlaying: (playing: boolean) => void;
  /** Active milliseconds since the previous call (for `activeMsDelta`). */
  takeDelta: () => number;
  /** All active milliseconds so far; updated every second. */
  totalMs: Ref<number>;
}

const INPUT_WINDOW_MS = 60_000;
const TICK_MS = 1_000;
/** More event-loop time than this between two readings: the page was frozen, not counted. */
const FROZEN_MS = 5 * TICK_MS;
/** The wall clock ran this much further than the event loop's clock: the machine slept. */
const CLOCK_JUMP_MS = 70_000;

const isPageVisible = (): boolean => document.visibilityState === 'visible';

export function useActiveTimer(): ActiveTimer {
  const totalMs = ref(0);
  let lastInputAt = Date.now();
  let accountedUntil = lastInputAt;
  let loopTime = performance.now();
  let playing = false;
  let visible = isPageVisible();
  let untaken = 0;

  /** False when the span since the last reading could not have been spent on the page. */
  function pageRan(wallSpan: number): boolean {
    const now = performance.now();
    const loopSpan = now - loopTime;
    loopTime = now;
    return loopSpan <= FROZEN_MS && wallSpan - loopSpan <= CLOCK_JUMP_MS;
  }

  /** Adds the active part of the time since the last call; the state was constant meanwhile. */
  function accrue(): void {
    const now = Date.now();
    const from = accountedUntil;
    accountedUntil = now;
    if (!pageRan(now - from)) return;
    let activeUntil = from;
    if (playing) activeUntil = now;
    else if (visible) activeUntil = Math.min(now, lastInputAt + INPUT_WINDOW_MS);
    const gained = activeUntil - from;
    if (gained <= 0) return;
    untaken += gained;
    totalMs.value += gained;
  }

  function markActive(): void {
    accrue();
    lastInputAt = accountedUntil;
  }

  function setPlaying(next: boolean): void {
    accrue();
    playing = next;
  }

  function takeDelta(): number {
    accrue();
    const delta = untaken;
    untaken = 0;
    return delta;
  }

  function onVisibilityChange(): void {
    accrue();
    visible = isPageVisible();
  }

  const timer = setInterval(accrue, TICK_MS);
  document.addEventListener('visibilitychange', onVisibilityChange);
  onScopeDispose(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  });

  return { markActive, setPlaying, takeDelta, totalMs };
}
