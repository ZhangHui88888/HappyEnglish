/**
 * Entry point of the word-session engine (SPEC 6.9): builds the engine of a loaded or resumed
 * session. The commands live in `word-session-answers.ts` (judging answers) and
 * `word-session-flow.ts` (moving on, skipping, marking known), the read-only views in
 * `word-session-progress.ts`, settings changes in `word-session-state.ts`.
 */
import { WORD_SESSION_MODES } from 'src/constants/practice';
import type {
  AnsweredStep,
  PracticeWord,
  WordSessionMode,
  WordSessionState,
  WordStepMode,
} from 'src/models/practice';
import { buildStepQueue, firstTryItem, stepsForWord } from './word-steps';
import {
  decideOutcome,
  emptyRecord,
  historyEntry,
  recordOf,
  startNext,
  stepsOf,
  withJudgedTry,
} from './word-session-state';
import type { WordSessionEngine, WordSessionSettings } from './word-session-types';

/** The session's mode; an unknown value (never sent by the server) is run as dictation. */
const toMode = (mode: string): WordSessionMode =>
  WORD_SESSION_MODES.find((known) => known === mode) ?? 'dictation';

/** Words that can take a step of the mode, first occurrence of each word key only. */
function playableWords(mode: WordSessionMode, words: readonly PracticeWord[]): PracticeWord[] {
  const seen = new Set<string>();
  return words.filter((word) => {
    const playable = !seen.has(word.wordKey) && stepsForWord(mode, word).length > 0;
    seen.add(word.wordKey);
    return playable;
  });
}

/** Replays a first try the server recorded; unknown words and repeated steps are ignored. */
function resumeStep(engine: WordSessionEngine, answered: AnsweredStep): WordSessionEngine {
  const { wordKey, mode: step, isCorrect } = answered;
  const steps = stepsOf(engine, wordKey);
  const record = recordOf(engine, wordKey);
  if (!steps.includes(step) || step in record.firstTries) return engine;
  const entry = historyEntry(firstTryItem(wordKey, step), isCorrect, answered.answer ?? '');
  const outcome = answered.wordOutcome ?? decideOutcome(record, steps, step, isCorrect);
  return withJudgedTry(engine, entry, outcome);
}

/**
 * The engine of a session as `POST /sessions` or `GET /sessions/:id` returned it. Steps that
 * already had a first try (`state.answered`) are done; the queue holds the rest in run order
 * (smart: rounds of ten words, listen-choice for the round, then dictation). The first step
 * is current, shown at `now`.
 */
export function createWordSessionEngine(
  state: WordSessionState,
  settings: WordSessionSettings,
  now = Date.now(),
): WordSessionEngine {
  const mode = toMode(state.session.mode);
  const words = playableWords(mode, state.words);
  const fresh: WordSessionEngine = {
    mode,
    settings,
    words,
    steps: Object.fromEntries(words.map((word) => [word.wordKey, stepsForWord(mode, word)])),
    records: Object.fromEntries(words.map((word) => [word.wordKey, emptyRecord()])),
    current: null,
    queue: [],
    history: [],
  };
  const resumed = state.answered.reduce(resumeStep, fresh);
  const isAnswered = (wordKey: string, step: WordStepMode): boolean =>
    step in recordOf(resumed, wordKey).firstTries;
  const queue = buildStepQueue(mode, words, resumed.steps, isAnswered);
  return startNext({ ...resumed, queue }, now);
}
