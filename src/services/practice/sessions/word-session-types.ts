/**
 * Types of the word-session engine: a framework-free state machine over plain, immutable
 * objects. Every command takes an engine and returns a new one (the input is never changed),
 * together with the attempts to post and what happened. A view keeps the engine in a
 * `shallowRef` inside its run (`active-runs.ts`) and replaces it with each update.
 */
import type {
  AttemptInput,
  PracticeWord,
  WordOutcome,
  WordSessionMode,
  WordStepMode,
} from 'src/models/practice';
import type {
  PracticeAnswerPreferences,
  PracticeDisplayPreferences,
} from 'src/models/practice-preferences';

/** An attempt as the engine produces it; the session reporter adds the client id. */
export type AttemptDraft = Omit<AttemptInput, 'clientId'>;

/** The preferences that change the engine's rules (everything else is UI timing). */
export type WordSessionSettings = Pick<
  PracticeAnswerPreferences,
  'wrongLoop' | 'requireCorrection' | 'continuous'
> &
  Pick<PracticeDisplayPreferences, 'studyMode'>;

/** The rules in force after combining the settings with the session mode. */
export interface WordSessionRules {
  /** Continuous dictation (dictation mode only): an empty answer skips the word. */
  continuous: boolean;
  studyMode: boolean;
  /** Wrong-word loop; off in continuous dictation and in study mode. */
  loop: boolean;
  /** Forced correction of wrong typed answers; off in continuous dictation and study mode. */
  correction: boolean;
  /** False in study mode: no attempt is produced. */
  postsAttempts: boolean;
}

/** One step of one word waiting in the queue. */
export interface WordStepItem {
  wordKey: string;
  step: WordStepMode;
  /** A try of the wrong-word loop: posted with `isFirstTry: false`, never carries the outcome. */
  loop: boolean;
  /** Right loop tries in a row so far; two of them leave the loop. */
  loopStreak: number;
}

/**
 * - `answering`: waiting for an answer.
 * - `correct`: answered right; the UI shows the reveal panel (0.8 s), then calls `advance`.
 * - `wrong`: answered wrong; the UI shows the answer and waits for Enter / a click (`advance`).
 * - `correcting`: a wrong typed answer under forced correction; the correct spelling must be
 *   typed (`submitCorrection`) or the correction left (`advance`). Whether the answer stays
 *   visible or hides after 2 s is UI timing (`keepAnswerVisible`).
 * - `corrected`: the correction was typed right; the UI keeps the answer shown, plays the word
 *   once more and waits for Enter / a click (`advance`).
 */
export type WordStepPhase = 'answering' | 'correct' | 'wrong' | 'correcting' | 'corrected';

export interface CurrentStep {
  item: WordStepItem;
  phase: WordStepPhase;
  /** When the step was shown (ms since the epoch); `responseMs` is measured from here. */
  shownAt: number;
  /** The submitted typed answer, trimmed; `''` before answering, for choices and "don't know". */
  answer: string;
  /** The option picked in a choice step; `null` otherwise (also for "don't know"). */
  chosenIndex: number | null;
  /** Wrong correction tries so far (the UI clears the input after each one). */
  correctionTries: number;
}

/** What the engine knows about one word of the run. */
export interface WordRecord {
  /** Correctness of the first try of each step that had one. */
  firstTries: Partial<Record<WordStepMode, boolean>>;
  /** Decided by the first wrong first try, or by the last first try when all were right. */
  outcome: WordOutcome | null;
  /** Wrong typed answers (first and loop tries) in order, without duplicates. */
  wrongAnswers: readonly string[];
  /** Left without an attempt (continuous dictation with an empty answer, audio failure). */
  skipped: boolean;
  /** Marked as known during the session. */
  known: boolean;
}

/** One judged answer, oldest first (resumed first tries included). */
export interface HistoryEntry {
  wordKey: string;
  step: WordStepMode;
  isCorrect: boolean;
  answer: string;
  loop: boolean;
}

export interface WordSessionEngine {
  mode: WordSessionMode;
  settings: WordSessionSettings;
  /** The words that can take at least one step of the mode, in run order. */
  words: readonly PracticeWord[];
  /** Steps of each word in this run, in order. */
  steps: Readonly<Record<string, readonly WordStepMode[]>>;
  records: Readonly<Record<string, WordRecord>>;
  /** `null` once the queue is exhausted: the session is complete. */
  current: CurrentStep | null;
  /** The items after the current one. */
  queue: readonly WordStepItem[];
  history: readonly HistoryEntry[];
}

/**
 * - `ignored`: the command does not apply in the current phase; nothing changed.
 * - `correct` / `wrong`: an answer was judged (play the matching sound).
 * - `retry`: a wrong correction try; clear the input.
 * - `moved`: the session moved to the next step, or completed (`isSessionComplete`).
 * - `updated`: something changed without moving (a word of the list was marked known, a
 *   correction was typed right).
 */
export type WordSessionEvent = 'ignored' | 'correct' | 'wrong' | 'retry' | 'moved' | 'updated';

export interface WordSessionUpdate {
  engine: WordSessionEngine;
  /** Queue each one with `useSessionReporter().queueAttempt`. */
  attempts: AttemptDraft[];
  event: WordSessionEvent;
}

export type WordStatus = 'pending' | 'correct' | 'wrong' | 'skipped' | 'known';
