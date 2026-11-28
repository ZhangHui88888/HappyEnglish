/**
 * Commands that judge an answer to the current step: a typed answer, a picked option, or
 * "don't know". `now` (ms since the epoch) defaults to the clock; it sets `responseMs`.
 */
import {
  correctOptionIndex,
  isChoiceStep,
  isTypedAnswerCorrect,
  normalizeTypedAnswer,
} from './word-answer';
import { requeueForLoop } from './word-steps';
import { skipWord } from './word-session-flow';
import {
  decideOutcome,
  effectiveRules,
  historyEntry,
  recordOf,
  stepsOf,
  unchanged,
  withJudgedTry,
  wordOf,
} from './word-session-state';
import type {
  AttemptDraft,
  CurrentStep,
  WordSessionEngine,
  WordSessionUpdate,
} from './word-session-types';

interface Verdict {
  isCorrect: boolean;
  answer: string;
  chosenIndex: number | null;
}

/**
 * Records the verdict: the word's first try (and outcome) or loop try, the wrong-word loop,
 * the next phase (forced correction for wrong typed answers when it is on) and the attempt.
 */
function judge(
  engine: WordSessionEngine,
  current: CurrentStep,
  verdict: Verdict,
  now: number,
): WordSessionUpdate {
  const { item } = current;
  const { isCorrect, answer } = verdict;
  const rules = effectiveRules(engine);
  const steps = stepsOf(engine, item.wordKey);
  const outcome = item.loop
    ? null
    : decideOutcome(recordOf(engine, item.wordKey), steps, item.step, isCorrect);
  const entry = historyEntry(item, isCorrect, answer);
  const corrects = !isCorrect && rules.correction && !isChoiceStep(item.step);
  const phase = isCorrect ? 'correct' : corrects ? 'correcting' : 'wrong';
  const judged: WordSessionEngine = {
    ...withJudgedTry(engine, entry, outcome),
    current: { ...current, phase, answer, chosenIndex: verdict.chosenIndex },
    queue: rules.loop ? requeueForLoop(engine.queue, item, isCorrect) : engine.queue,
  };
  const attempt: AttemptDraft = {
    wordKey: item.wordKey,
    mode: item.step,
    isCorrect,
    isFirstTry: !item.loop,
    ...(outcome ? { wordOutcome: outcome } : {}),
    ...(answer ? { answer } : {}),
    responseMs: Math.max(0, Math.round(now - current.shownAt)),
  };
  const attempts = rules.postsAttempts ? [attempt] : [];
  return { engine: judged, attempts, event: isCorrect ? 'correct' : 'wrong' };
}

/**
 * Judges a typed answer (dictation / recall step). An empty answer does nothing, except in
 * continuous dictation, where it skips the word without an attempt.
 */
export function submitTyped(
  engine: WordSessionEngine,
  input: string,
  now = Date.now(),
): WordSessionUpdate {
  const current = engine.current;
  if (current?.phase !== 'answering' || isChoiceStep(current.item.step)) return unchanged(engine);
  const word = wordOf(engine, current.item.wordKey);
  const answer = input.replace(/\s+/g, ' ').trim();
  if (!word) return unchanged(engine);
  if (normalizeTypedAnswer(answer) === '') {
    return effectiveRules(engine).continuous ? skipWord(engine, now) : unchanged(engine);
  }
  const isCorrect = isTypedAnswerCorrect(answer, word.headword);
  return judge(engine, current, { isCorrect, answer, chosenIndex: null }, now);
}

/** Judges the option at `optionIndex` (0-based) of a choice step. */
export function submitChoice(
  engine: WordSessionEngine,
  optionIndex: number,
  now = Date.now(),
): WordSessionUpdate {
  const current = engine.current;
  if (current?.phase !== 'answering' || !isChoiceStep(current.item.step)) return unchanged(engine);
  const word = wordOf(engine, current.item.wordKey);
  const options = word?.options ?? [];
  if (!word || !Number.isInteger(optionIndex) || !options[optionIndex]) return unchanged(engine);
  const isCorrect = optionIndex === correctOptionIndex(word);
  return judge(engine, current, { isCorrect, answer: '', chosenIndex: optionIndex }, now);
}

/** "Don't know": a wrong answer without input, for typed and choice steps alike. */
export function dontKnow(engine: WordSessionEngine, now = Date.now()): WordSessionUpdate {
  const current = engine.current;
  if (current?.phase !== 'answering') return unchanged(engine);
  return judge(engine, current, { isCorrect: false, answer: '', chosenIndex: null }, now);
}
