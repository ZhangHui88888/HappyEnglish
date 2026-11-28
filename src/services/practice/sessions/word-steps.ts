/** The step queue of a word session: which steps each word takes and in which order. */
import { MODE_STEPS } from 'src/constants/practice';
import type { PracticeWord, WordSessionMode, WordStepMode } from 'src/models/practice';
import { canTakeStep } from './word-answer';
import type { WordStepItem } from './word-session-types';

/** Smart mode works in rounds: listen-choice for ten words, then dictation for the same ten. */
export const SMART_ROUND_SIZE = 10;
/** A wrong word comes back as the fourth item after the one it failed (or at the end). */
const LOOP_REINSERT_POSITION = 4;
/** Right loop tries in a row that take a word out of the loop. */
const LOOP_PASS_STREAK = 2;

/** The steps of `mode` that `word` can take, in order (empty: the word cannot be practised). */
export function stepsForWord(mode: WordSessionMode, word: PracticeWord): WordStepMode[] {
  return MODE_STEPS[mode].filter((step) => canTakeStep(word, step));
}

export const firstTryItem = (wordKey: string, step: WordStepMode): WordStepItem => ({
  wordKey,
  step,
  loop: false,
  loopStreak: 0,
});

function rounds(mode: WordSessionMode, words: readonly PracticeWord[]): PracticeWord[][] {
  if (mode !== 'smart') return [[...words]];
  const groups: PracticeWord[][] = [];
  for (let start = 0; start < words.length; start += SMART_ROUND_SIZE) {
    groups.push(words.slice(start, start + SMART_ROUND_SIZE));
  }
  return groups;
}

/**
 * The first-try items of a run: per round (smart) or for the whole list (other modes), each
 * step of the mode for every word that takes it. Steps that already had a first try
 * (`isAnswered`, a resumed session) are left out.
 */
export function buildStepQueue(
  mode: WordSessionMode,
  words: readonly PracticeWord[],
  steps: Readonly<Record<string, readonly WordStepMode[]>>,
  isAnswered: (wordKey: string, step: WordStepMode) => boolean,
): WordStepItem[] {
  return rounds(mode, words).flatMap((round) =>
    MODE_STEPS[mode].flatMap((step) =>
      round
        .filter(({ wordKey }) => steps[wordKey]?.includes(step) && !isAnswered(wordKey, step))
        .map(({ wordKey }) => firstTryItem(wordKey, step)),
    ),
  );
}

/**
 * The queue after `item` was answered while the wrong-word loop is on: a wrong answer puts
 * the step back with a streak of 0; a right loop try puts it back with the streak raised until
 * two rights in a row leave the loop. A right first try leaves the queue as it is.
 */
export function requeueForLoop(
  queue: readonly WordStepItem[],
  item: WordStepItem,
  isCorrect: boolean,
): readonly WordStepItem[] {
  const loopStreak = isCorrect ? item.loopStreak + 1 : 0;
  if (isCorrect && (!item.loop || loopStreak >= LOOP_PASS_STREAK)) return queue;
  const index = Math.min(LOOP_REINSERT_POSITION - 1, queue.length);
  const retry: WordStepItem = { ...item, loop: true, loopStreak };
  return [...queue.slice(0, index), retry, ...queue.slice(index)];
}
