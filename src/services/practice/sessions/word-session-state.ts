/** Shared helpers of the word-session engine: rules, lookups, records and the step cursor. */
import type { PracticeWord, WordExample, WordOutcome, WordStepMode } from 'src/models/practice';
import type { PracticePreferences } from 'src/models/practice-preferences';
import type {
  CurrentStep,
  HistoryEntry,
  WordRecord,
  WordSessionEngine,
  WordSessionEvent,
  WordSessionRules,
  WordSessionSettings,
  WordSessionUpdate,
  WordStepItem,
} from './word-session-types';

/** The engine settings contained in the practice preferences. */
export function wordSessionSettings(
  preferences: Pick<PracticePreferences, 'answer' | 'display'>,
): WordSessionSettings {
  const { wrongLoop, requireCorrection, continuous } = preferences.answer;
  return { wrongLoop, requireCorrection, continuous, studyMode: preferences.display.studyMode };
}

/** The settings combined with the mode: continuous dictation and study mode relax the rules. */
export function effectiveRules(engine: WordSessionEngine): WordSessionRules {
  const { settings } = engine;
  const continuous = settings.continuous && engine.mode === 'dictation';
  const relaxed = continuous || settings.studyMode;
  return {
    continuous,
    studyMode: settings.studyMode,
    loop: settings.wrongLoop && !relaxed,
    correction: settings.requireCorrection && !relaxed,
    postsAttempts: !settings.studyMode,
  };
}

/** New settings (the preferences changed); turning the loop off drops the queued loop tries. */
export function updateSettings(
  engine: WordSessionEngine,
  settings: WordSessionSettings,
): WordSessionEngine {
  const next = { ...engine, settings };
  return effectiveRules(next).loop ? next : { ...next, queue: next.queue.filter((i) => !i.loop) };
}

/** Fills in example sentences found later (example harvest); existing examples are kept. */
export function withExamples(
  engine: WordSessionEngine,
  examples: Readonly<Record<string, WordExample>>,
): WordSessionEngine {
  const fill = (word: PracticeWord): PracticeWord => {
    const example = examples[word.wordKey];
    return example && !word.example ? { ...word, example } : word;
  };
  const words = engine.words.map(fill);
  return words.some((word, index) => word !== engine.words[index]) ? { ...engine, words } : engine;
}

export const emptyRecord = (): WordRecord => ({
  firstTries: {},
  outcome: null,
  wrongAnswers: [],
  skipped: false,
  known: false,
});

export function wordOf(engine: WordSessionEngine, wordKey: string): PracticeWord | undefined {
  return engine.words.find((word) => word.wordKey === wordKey);
}

export function recordOf(engine: WordSessionEngine, wordKey: string): WordRecord {
  return engine.records[wordKey] ?? emptyRecord();
}

export function stepsOf(engine: WordSessionEngine, wordKey: string): readonly WordStepMode[] {
  return engine.steps[wordKey] ?? [];
}

/** Done for progress: every step had a first try, or the word was skipped or marked known. */
export function isWordDone(engine: WordSessionEngine, wordKey: string): boolean {
  const record = recordOf(engine, wordKey);
  const steps = stepsOf(engine, wordKey);
  return record.known || record.skipped || steps.every((step) => step in record.firstTries);
}

export function withRecord(
  engine: WordSessionEngine,
  wordKey: string,
  patch: Partial<WordRecord>,
): WordSessionEngine {
  const records = { ...engine.records, [wordKey]: { ...recordOf(engine, wordKey), ...patch } };
  return { ...engine, records };
}

/**
 * The outcome a first try decides (SPEC 6.7, exactly one per word): the first wrong first
 * try, or the first try that completes the word's steps when every one of them was right.
 */
export function decideOutcome(
  record: WordRecord,
  steps: readonly WordStepMode[],
  step: WordStepMode,
  isCorrect: boolean,
): WordOutcome | null {
  if (record.outcome !== null) return null;
  if (!isCorrect) return 'wrong';
  return steps.every((other) => other === step || other in record.firstTries) ? 'correct' : null;
}

export const historyEntry = (
  item: WordStepItem,
  isCorrect: boolean,
  answer: string,
): HistoryEntry => ({ wordKey: item.wordKey, step: item.step, isCorrect, answer, loop: item.loop });

/** The record after a judged try that decided `outcome` (or nothing). */
function recordTry(
  record: WordRecord,
  entry: HistoryEntry,
  outcome: WordOutcome | null,
): WordRecord {
  const { step, isCorrect, answer } = entry;
  const firstTries = entry.loop ? record.firstTries : { ...record.firstTries, [step]: isCorrect };
  const keepAnswer = !isCorrect && answer !== '' && !record.wrongAnswers.includes(answer);
  return {
    ...record,
    firstTries,
    outcome: record.outcome ?? outcome,
    wrongAnswers: keepAnswer ? [...record.wrongAnswers, answer] : record.wrongAnswers,
  };
}

/** Records a judged try in the word's record and in the history. */
export function withJudgedTry(
  engine: WordSessionEngine,
  entry: HistoryEntry,
  outcome: WordOutcome | null,
): WordSessionEngine {
  const record = recordTry(recordOf(engine, entry.wordKey), entry, outcome);
  return { ...withRecord(engine, entry.wordKey, record), history: [...engine.history, entry] };
}

const showStep = (item: WordStepItem, now: number): CurrentStep => ({
  item,
  phase: 'answering',
  shownAt: now,
  answer: '',
  chosenIndex: null,
  correctionTries: 0,
});

/** Makes the first queued item current (or completes the session when the queue is empty). */
export function startNext(engine: WordSessionEngine, now: number): WordSessionEngine {
  const [next, ...rest] = engine.queue;
  return { ...engine, current: next ? showStep(next, now) : null, queue: rest };
}

export const unchanged = (engine: WordSessionEngine): WordSessionUpdate => ({
  engine,
  attempts: [],
  event: 'ignored',
});

export const changed = (
  engine: WordSessionEngine,
  event: Exclude<WordSessionEvent, 'ignored'>,
): WordSessionUpdate => ({ engine, attempts: [], event });
