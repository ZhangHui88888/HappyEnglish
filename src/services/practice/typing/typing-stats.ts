/**
 * Typing measurements shared by the normal mode and the game: speed in words per minute
 * (5 characters = 1 word), accuracy over all keystrokes, and the run clock, which only runs
 * while the learner is typing (not before the first key, not while paused).
 */

const CHARACTERS_PER_WORD = 5;
/** IELTS computer-delivered writing: 30 WPM or more is comfortable for the essay tasks. */
export const IELTS_TYPING_GOAL_WPM = 30;
/** Speeds over less than a second jump wildly, so at least one second is measured. */
const MIN_MEASURED_MS = 1000;
const MS_PER_MINUTE = 60_000;

/** Net speed: correctly typed characters ÷ 5 per minute, rounded. */
export function wordsPerMinute(correctCharacters: number, elapsedMs: number): number {
  if (correctCharacters <= 0) return 0;
  const minutes = Math.max(elapsedMs, MIN_MEASURED_MS) / MS_PER_MINUTE;
  return Math.round(correctCharacters / CHARACTERS_PER_WORD / minutes);
}

/** Share of keystrokes that were right when they were made (corrected mistakes still count). */
export function accuracyRatio(keystrokes: number, errors: number): number {
  if (keystrokes <= 0) return 1;
  return Math.min(Math.max((keystrokes - errors) / keystrokes, 0), 1);
}

/** Below a thousandth: what `ratio * 1000` loses to binary fractions (0.29 * 1000 = 289.99…). */
const FLOOR_SLACK = 1e-6;

/**
 * An accuracy ratio as a percentage with one decimal, rounded down, so a single mistake never
 * shows as 100: 1 error in 420 keys is 99.7. Only a run without mistakes reaches 100.
 */
export function accuracyPercent(ratio: number): number {
  return Math.floor(ratio * 1000 + FLOOR_SLACK) / 10;
}

/** `accuracyPercent` as a number in `locale`: "99.7", "99,7", "100". */
export function formatAccuracy(ratio: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(accuracyPercent(ratio));
}

const twoDigits = (value: number): string => String(value).padStart(2, '0');

/** `m:ss`, or `h:mm:ss` from one hour on. */
export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = twoDigits(totalSeconds % 60);
  return hours > 0
    ? `${String(hours)}:${twoDigits(minutes)}:${seconds}`
    : `${String(minutes)}:${seconds}`;
}

export interface TypingClock {
  /** Time measured before `runningSince`. */
  readonly elapsedMs: number;
  /** When the clock was last started; `null` while it stands. */
  readonly runningSince: number | null;
}

export const IDLE_CLOCK: TypingClock = { elapsedMs: 0, runningSince: null };

/** The clock started (when `running`) or stopped at `now`; unchanged when already so. */
export function setClockRunning(clock: TypingClock, running: boolean, now: number): TypingClock {
  if (running) return clock.runningSince === null ? { ...clock, runningSince: now } : clock;
  if (clock.runningSince === null) return clock;
  return { elapsedMs: clock.elapsedMs + Math.max(0, now - clock.runningSince), runningSince: null };
}

export function clockElapsed(clock: TypingClock, now: number): number {
  const running = clock.runningSince === null ? 0 : Math.max(0, now - clock.runningSince);
  return clock.elapsedMs + running;
}
