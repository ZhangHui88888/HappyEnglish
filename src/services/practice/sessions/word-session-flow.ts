/**
 * Commands of the word-session engine that move through the queue without judging an answer:
 * forced correction, advancing, skipping, marking known. None of them produces an attempt.
 */
import { isTypedAnswerCorrect, normalizeTypedAnswer } from './word-answer';
import { firstTryItem } from './word-steps';
import {
  changed,
  isWordDone,
  recordOf,
  startNext,
  stepsOf,
  unchanged,
  withRecord,
  wordOf,
} from './word-session-state';
import type { WordRecord, WordSessionEngine, WordSessionUpdate } from './word-session-types';

/** Leaves the reveal of an answered step, or the forced correction, for the next step. */
export function advance(engine: WordSessionEngine, now = Date.now()): WordSessionUpdate {
  const phase = engine.current?.phase;
  if (phase === undefined || phase === 'answering') return unchanged(engine);
  return changed(startNext(engine, now), 'moved');
}

/**
 * A correction try: the right spelling ends the correction and stays on the word (`corrected`,
 * left with `advance`), a wrong one counts as a failed try (the UI clears the input).
 * Correction typing is never an attempt; an empty input does nothing.
 */
export function submitCorrection(engine: WordSessionEngine, input: string): WordSessionUpdate {
  const current = engine.current;
  if (current?.phase !== 'correcting' || normalizeTypedAnswer(input) === '') {
    return unchanged(engine);
  }
  const word = wordOf(engine, current.item.wordKey);
  if (word && isTypedAnswerCorrect(input, word.headword)) {
    return changed({ ...engine, current: { ...current, phase: 'corrected' } }, 'updated');
  }
  const retry = { ...current, correctionTries: current.correctionTries + 1 };
  return changed({ ...engine, current: retry }, 'retry');
}

function withoutWord(
  engine: WordSessionEngine,
  wordKey: string,
  patch: Partial<WordRecord>,
): WordSessionEngine {
  const queue = engine.queue.filter((item) => item.wordKey !== wordKey);
  return { ...withRecord(engine, wordKey, patch), queue };
}

/**
 * Leaves the current word without an attempt (audio failure, continuous dictation without an
 * answer); its remaining steps are dropped and the summary lists it as skipped.
 */
export function skipWord(engine: WordSessionEngine, now = Date.now()): WordSessionUpdate {
  const current = engine.current;
  if (current?.phase !== 'answering') return unchanged(engine);
  return changed(
    startNext(withoutWord(engine, current.item.wordKey, { skipped: true }), now),
    'moved',
  );
}

/** Takes a word of the run out of the queue with `flag` set; the current word moves on. */
function takeOut(
  engine: WordSessionEngine,
  wordKey: string,
  flag: 'known' | 'skipped',
  now: number,
): WordSessionUpdate {
  if (!(wordKey in engine.records) || recordOf(engine, wordKey)[flag]) return unchanged(engine);
  const next = withoutWord(engine, wordKey, { [flag]: true });
  if (engine.current?.item.wordKey !== wordKey) return changed(next, 'updated');
  return changed(startNext(next, now), 'moved');
}

/** Takes a word of the run out of the queue without an attempt (it was marked known). */
export function markKnown(
  engine: WordSessionEngine,
  wordKey: string,
  now = Date.now(),
): WordSessionUpdate {
  return takeOut(engine, wordKey, 'known', now);
}

/**
 * Takes a word of the run out of the queue as skipped, like `skipWord` did before (a resumed
 * session lists the words it skipped without an attempt).
 */
export function markSkipped(
  engine: WordSessionEngine,
  wordKey: string,
  now = Date.now(),
): WordSessionUpdate {
  return takeOut(engine, wordKey, 'skipped', now);
}

/**
 * Ends the run (a session completed earlier opens on its summary): every word that is not
 * done yet counts as skipped, nothing is left to answer.
 */
export function skipRemaining(engine: WordSessionEngine): WordSessionEngine {
  const records = { ...engine.records };
  for (const { wordKey } of engine.words) {
    if (!isWordDone(engine, wordKey))
      records[wordKey] = { ...recordOf(engine, wordKey), skipped: true };
  }
  return { ...engine, records, current: null, queue: [] };
}

/**
 * Undoes `markKnown`: the word's steps that never had a first try come next in the queue (or
 * become current when the session had already run out of steps).
 */
export function undoMarkKnown(
  engine: WordSessionEngine,
  wordKey: string,
  now = Date.now(),
): WordSessionUpdate {
  const record = recordOf(engine, wordKey);
  if (!record.known) return unchanged(engine);
  const pending = stepsOf(engine, wordKey)
    .filter((step) => !(step in record.firstTries))
    .map((step) => firstTryItem(wordKey, step));
  const restored = {
    ...withRecord(engine, wordKey, { known: false }),
    queue: [...pending, ...engine.queue],
  };
  if (restored.current !== null || pending.length === 0) return changed(restored, 'updated');
  return changed(startNext(restored, now), 'moved');
}
