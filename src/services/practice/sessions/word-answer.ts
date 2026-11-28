/** Answer checks of the word session (SPEC 6.9) and which steps a word can take. */
import type { PracticeWord, WordStepMode } from 'src/models/practice';

const CURLY_APOSTROPHES = /[‘’]/g;
const CHOICE_STEPS: ReadonlySet<WordStepMode> = new Set(['listen_choice', 'read_choice']);

/**
 * A typed answer reduced to what the check compares: curly apostrophes made straight,
 * whitespace runs collapsed to one space, trimmed, lower-cased. Nothing else.
 */
export function normalizeTypedAnswer(text: string): string {
  return text.replace(CURLY_APOSTROPHES, "'").replace(/\s+/g, ' ').trim().toLowerCase();
}

/** True when the typed `input` spells `headword` (an empty input is never right). */
export function isTypedAnswerCorrect(input: string, headword: string): boolean {
  const typed = normalizeTypedAnswer(input);
  return typed !== '' && typed === normalizeTypedAnswer(headword);
}

/** Index of the word's own meaning among its options; -1 when it has no usable options. */
export function correctOptionIndex(word: PracticeWord): number {
  return word.options?.findIndex((option) => option.wordKey === word.wordKey) ?? -1;
}

export function isChoiceStep(step: WordStepMode): boolean {
  return CHOICE_STEPS.has(step);
}

/** Choice steps need the four options, recall needs a definition, dictation needs nothing. */
export function canTakeStep(word: PracticeWord, step: WordStepMode): boolean {
  if (isChoiceStep(step)) return correctOptionIndex(word) >= 0;
  return step !== 'recall' || word.definition.trim() !== '';
}
