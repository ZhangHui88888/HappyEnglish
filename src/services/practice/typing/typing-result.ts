/**
 * Result of a finished typing run, the activity session that stores it (SPEC 6.14: one
 * `POST /activity-sessions`), and reading the stored numbers back for the history list.
 */
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { StartActivitySessionInput } from 'src/models/practice';
import { typingStats, wordCounts, type TypingState } from './typing-engine';
import type { TypingSourceMeta } from './typing-source';
import { accuracyRatio, wordsPerMinute } from './typing-stats';
import type { TypingMode } from './typing-target';
import { spawnedWords } from './word-rain-engine';
import { rainLevel } from './word-rain-rules';
import type { RainState } from './word-rain-types';

export interface TypingResult {
  mode: TypingMode;
  wpm: number;
  /** 0–1. */
  accuracy: number;
  /** Correctly typed characters. */
  characters: number;
  errors: number;
  keystrokes: number;
  /** Time on the run clock (what the speed is measured over). */
  elapsedMs: number;
  /** Active study time of the run (SPEC 6.6), stored with the session. */
  activeMs: number;
  /** Normal: words of the text and words typed; game: words that appeared and words cleared. */
  totalItems: number;
  completedItems: number;
  score?: number;
  level?: number;
  /** Game only: the learner finished it with lives left (it was not lost). */
  stopped?: true;
}

interface StoredTypingMeta {
  wpm?: number;
  accuracy?: number;
  characters?: number;
  errors?: number;
  score?: number;
  level?: number;
}

const STORED_TITLE_LENGTH = 200;
const ACCURACY_DIGITS = 10_000;

export function normalResult(
  state: TypingState,
  elapsedMs: number,
  activeMs: number,
): TypingResult {
  const stats = typingStats(state, elapsedMs);
  const words = wordCounts(state);
  return {
    mode: 'normal',
    wpm: stats.wpm,
    accuracy: stats.accuracy,
    characters: stats.characters,
    errors: stats.errors,
    keystrokes: state.keystrokes,
    elapsedMs,
    activeMs,
    totalItems: words.total,
    completedItems: words.done,
  };
}

export function rainResult(state: RainState, activeMs: number): TypingResult {
  return {
    mode: 'game',
    wpm: wordsPerMinute(state.correctCharacters, state.elapsedMs),
    accuracy: accuracyRatio(state.keystrokes, state.errors),
    characters: state.correctCharacters,
    errors: state.errors,
    keystrokes: state.keystrokes,
    elapsedMs: state.elapsedMs,
    activeMs,
    totalItems: spawnedWords(state),
    completedItems: state.cleared,
    score: state.score,
    level: rainLevel(state.cleared),
    ...(state.lives > 0 ? { stopped: true as const } : {}),
  };
}

/** A run without a single keystroke is not worth a history entry. */
export function isWorthSaving(result: TypingResult): boolean {
  return result.keystrokes > 0;
}

interface TypingSessionContext {
  /** Name of the source in the UI language: only rows without `meta.source` show it. */
  title: string;
  localDate: string;
  materialId?: number;
  /** Stored as `meta.source`: lists name the run from it in their own UI language. */
  source?: TypingSourceMeta;
}

/** The request that stores a finished run. */
export function activitySessionInput(
  result: TypingResult,
  context: TypingSessionContext,
): StartActivitySessionInput {
  const game = result.mode === 'game' ? { score: result.score ?? 0, level: result.level ?? 1 } : {};
  return {
    kind: 'typing',
    mode: result.mode,
    title: context.title.trim().slice(0, STORED_TITLE_LENGTH),
    localDate: context.localDate,
    ...(context.materialId === undefined ? {} : { materialId: context.materialId }),
    activeMs: Math.min(Math.max(Math.round(result.activeMs), 0), PRACTICE_LIMITS.activityActiveMs),
    isCompleted: true,
    totalItems: result.totalItems,
    completedItems: result.completedItems,
    meta: {
      wpm: result.wpm,
      accuracy: Math.round(result.accuracy * ACCURACY_DIGITS) / ACCURACY_DIGITS,
      characters: result.characters,
      errors: result.errors,
      ...game,
      ...(context.source === undefined ? {} : { source: context.source }),
    },
  };
}

const META_FIELDS = ['wpm', 'accuracy', 'characters', 'errors', 'score', 'level'] as const;

/** The numbers of a stored run; fields that are missing or not finite numbers are left out. */
export function readTypingMeta(meta: Record<string, unknown>): StoredTypingMeta {
  const stored: StoredTypingMeta = {};
  for (const field of META_FIELDS) {
    const value = meta[field];
    if (typeof value === 'number' && Number.isFinite(value)) stored[field] = value;
  }
  return stored;
}
