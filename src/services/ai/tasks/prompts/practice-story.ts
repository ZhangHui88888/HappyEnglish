import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { ChatMessage } from 'src/services/ai/types/ai-service';
import {
  buildPracticeFollowUpPrompt,
  buildPracticeMessages,
  PRACTICE_WORD_FORM_RULE,
} from 'src/services/ai/tasks/prompts/practice-common';

/** Accepted length of a story, in English words over all its sentences. */
export const STORY_LENGTH = { min: 120, max: 220 } as const;
/** Length the prompt asks for: inside the accepted range, so that a small miss still passes. */
const STORY_TARGET_LENGTH = { min: 140, max: 200 } as const;
/** Longest accepted title in characters (what the server stores for `StoryInput.title`). */
export const STORY_TITLE_MAX_LENGTH = PRACTICE_LIMITS.storyTitleLength;

/** Messages asking for a story that uses every target word, as `{ title, sentences }` JSON. */
export function buildPracticeStoryMessages(words: readonly string[]): ChatMessage[] {
  return buildPracticeMessages({
    task: 'Write a short, coherent story that helps a learner remember the target words below.',
    rules: [
      `Use every target word at least once. ${PRACTICE_WORD_FORM_RULE}`,
      `Length: ${STORY_TARGET_LENGTH.min}–${STORY_TARGET_LENGTH.max} English words in total, never fewer than ${STORY_LENGTH.min} or more than ${STORY_LENGTH.max}.`,
      'Natural, everyday English at CEFR level B1–B2, with a clear beginning, middle and end.',
      'Split the story into its sentences: every item of "sentences" holds exactly one English sentence ("en") and its faithful, natural Simplified Chinese translation ("zh").',
      'Give the story a short English title of at most 8 words.',
    ],
    answer: 'one JSON object',
    shape:
      '{"title":"The story title","sentences":[{"en":"One English sentence.","zh":"Its Simplified Chinese translation."}]}',
    targets: words,
  });
}

/** The one follow-up request of a story that left out some target words. */
export function buildPracticeStoryMissingWordsPrompt(missing: readonly string[]): string {
  return buildPracticeFollowUpPrompt(
    `Your story does not use these target words: ${missing.join(', ')}.`,
    `Rewrite the story so that it uses every target word at least once. ${PRACTICE_WORD_FORM_RULE}`,
  );
}
