import type { ChatMessage } from 'src/services/ai/types/ai-service';
import {
  buildPracticeMessages,
  PRACTICE_WORD_FORM_RULE,
} from 'src/services/ai/tasks/prompts/practice-common';

/** Longest accepted example sentence, in English words. */
export const EXAMPLE_MAX_WORDS = 18;

/** Messages asking for one example sentence per target word, as a JSON array in input order. */
export function buildPracticeExamplesMessages(
  items: ReadonlyArray<{ word: string; meaning?: string }>,
): ChatMessage[] {
  return buildPracticeMessages({
    task: 'Write one example sentence for each target word below.',
    rules: [
      `Natural, everyday English at CEFR level B1–B2, at most ${EXAMPLE_MAX_WORDS} words per sentence.`,
      `Each sentence contains its own target word. ${PRACTICE_WORD_FORM_RULE}`,
      'When a meaning is given, use the word in that meaning, in a context that makes the meaning clear.',
      'Give a natural Simplified Chinese translation of each sentence.',
    ],
    answer: 'one JSON array that has one object per target word, in the given order,',
    shape:
      '[{"word":"the target word exactly as given","en":"The English sentence.","zh":"Its Simplified Chinese translation."}]',
    targets: items,
  });
}
