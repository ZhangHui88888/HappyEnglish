/** Read-only views of a word-session engine: current word, word list, progress, summary. */
import type { PracticeWord, SessionPatchInput, WordStepMode } from 'src/models/practice';
import { isChoiceStep, isTypedAnswerCorrect } from './word-answer';
import { isWordDone, recordOf, wordOf } from './word-session-state';
import type { WordRecord, WordSessionEngine, WordStatus } from './word-session-types';

export interface WordStatusEntry {
  word: PracticeWord;
  status: WordStatus;
}

/** The previous judged step, for the read-only "previous word" reveal panel. */
export interface PreviousEntry {
  word: PracticeWord;
  step: WordStepMode;
  isCorrect: boolean;
  /** What was typed; `''` for choices and "don't know". */
  answer: string;
}

export type ProgressCounts = Required<
  Pick<SessionPatchInput, 'totalItems' | 'completedItems' | 'correctItems' | 'wrongItems'>
>;

export interface WordSessionSummary {
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  known: number;
  /** correct / (correct + wrong); `null` while no word has an outcome. */
  accuracy: number | null;
  /** Words with the outcome `wrong` and what was typed for them (typed steps only). */
  wrongWords: Array<{ word: PracticeWord; answers: readonly string[] }>;
  skippedWords: PracticeWord[];
  knownWords: PracticeWord[];
}

export function currentWord(engine: WordSessionEngine): PracticeWord | undefined {
  return engine.current ? wordOf(engine, engine.current.item.wordKey) : undefined;
}

export function isSessionComplete(engine: WordSessionEngine): boolean {
  return engine.current === null;
}

/** True when `input` spells the word of the current typed step (auto-submit, correction). */
export function matchesCurrentWord(engine: WordSessionEngine, input: string): boolean {
  const step = engine.current?.item.step;
  const word = currentWord(engine);
  return (
    step !== undefined && !isChoiceStep(step) && isTypedAnswerCorrect(input, word?.headword ?? '')
  );
}

/** The outcome when there is one, else whether the word left the queue early. */
function wordStatus(record: WordRecord): WordStatus {
  if (record.outcome) return record.outcome;
  if (record.known) return 'known';
  return record.skipped ? 'skipped' : 'pending';
}

/** Every word of the run with its status, in run order (the word-list drawer). */
export function wordStatuses(engine: WordSessionEngine): WordStatusEntry[] {
  return engine.words.map((word) => ({ word, status: wordStatus(recordOf(engine, word.wordKey)) }));
}

const wordsWithStatus = (entries: readonly WordStatusEntry[], status: WordStatus) =>
  entries.filter((entry) => entry.status === status).map((entry) => entry.word);

/** Keys of the words left without an attempt so far, in run order (kept in the session meta). */
export function skippedWordKeys(engine: WordSessionEngine): string[] {
  return engine.words
    .filter(({ wordKey }) => recordOf(engine, wordKey).skipped)
    .map(({ wordKey }) => wordKey);
}

/**
 * The counters of `PATCH /sessions/:id`: total words, words done (every step had a first
 * try, or skipped, or known), words with the outcome correct / wrong.
 */
export function progressCounts(engine: WordSessionEngine): ProgressCounts {
  const statuses = wordStatuses(engine);
  return {
    totalItems: engine.words.length,
    completedItems: engine.words.filter(({ wordKey }) => isWordDone(engine, wordKey)).length,
    correctItems: wordsWithStatus(statuses, 'correct').length,
    wrongItems: wordsWithStatus(statuses, 'wrong').length,
  };
}

/** The judged step before the current one (the current answer itself is not "previous"). */
export function previousEntry(engine: WordSessionEngine): PreviousEntry | undefined {
  const answered = engine.current !== null && engine.current.phase !== 'answering';
  const history = answered ? engine.history.slice(0, -1) : engine.history;
  const last = history.at(-1);
  const word = last ? wordOf(engine, last.wordKey) : undefined;
  if (!last || !word) return undefined;
  return { word, step: last.step, isCorrect: last.isCorrect, answer: last.answer };
}

/** The end-of-session report (time comes from the active timer). */
export function buildSummary(engine: WordSessionEngine): WordSessionSummary {
  const statuses = wordStatuses(engine);
  const wrongWords = wordsWithStatus(statuses, 'wrong').map((word) => ({
    word,
    answers: recordOf(engine, word.wordKey).wrongAnswers,
  }));
  const skippedWords = wordsWithStatus(statuses, 'skipped');
  const knownWords = wordsWithStatus(statuses, 'known');
  const correct = wordsWithStatus(statuses, 'correct').length;
  const wrong = wrongWords.length;
  return {
    total: engine.words.length,
    correct,
    wrong,
    skipped: skippedWords.length,
    known: knownWords.length,
    accuracy: correct + wrong > 0 ? correct / (correct + wrong) : null,
    wrongWords,
    skippedWords,
    knownWords,
  };
}
