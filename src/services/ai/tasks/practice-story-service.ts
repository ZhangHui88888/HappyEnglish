import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { StorySentence } from 'src/models/practice-plan';
import { extractJson, isJsonObject, jsonText } from 'src/services/ai/tasks/practice-ai-json';
import {
  runPracticeJsonTask,
  type PracticeAiOptions,
} from 'src/services/ai/tasks/practice-ai-task';
import {
  countEnglishWords,
  findWordForm,
  uniqueByWordKey,
} from 'src/services/ai/tasks/practice-word-forms';
import {
  buildPracticeStoryMessages,
  buildPracticeStoryMissingWordsPrompt,
  STORY_LENGTH,
  STORY_TITLE_MAX_LENGTH,
} from 'src/services/ai/tasks/prompts/practice-story';
import type { AIModel } from 'src/services/ai/types/ai-model';

/** A generated story; with `words` and `modelName` added it is a `StoryInput` for the server. */
export interface GeneratedPracticeStory {
  title: string;
  sentences: StorySentence[];
}

function storyText(sentences: readonly StorySentence[]): string {
  return sentences.map((sentence) => sentence.en).join(' ');
}

function parseSentence(value: unknown, index: number): StorySentence {
  const record: Record<string, unknown> = isJsonObject(value) ? value : {};
  const en = jsonText(record, 'en');
  const zh = jsonText(record, 'zh');
  if (!en || !zh) throw new Error(`sentence ${index + 1} needs a non-empty "en" and "zh"`);
  // The server keeps a sentence only when it can be spoken and dictated: an English letter or digit.
  if (!/[A-Za-z0-9]/.test(en)) {
    throw new Error(`sentence ${index + 1} has no English letter or digit in "en"`);
  }
  const maxLength = PRACTICE_LIMITS.storySentenceLength;
  if (en.length > maxLength || zh.length > maxLength) {
    throw new Error(`sentence ${index + 1} is longer than ${maxLength} characters`);
  }
  return { en, zh };
}

function parseSentences(value: unknown): StorySentence[] {
  const { min, max } = PRACTICE_LIMITS.storySentences;
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw new Error(`"sentences" must be an array of ${min}–${max} sentences`);
  }
  return value.map((item: unknown, index) => parseSentence(item, index));
}

/** Validates a reply: title, sentences with both languages, total length (throws why not). */
function parseStory(text: string): GeneratedPracticeStory {
  const value = extractJson(text, 'object');
  const record: Record<string, unknown> = isJsonObject(value) ? value : {};
  const title = jsonText(record, 'title');
  if (!title || title.length > STORY_TITLE_MAX_LENGTH) {
    throw new Error(`"title" must be a text of 1–${STORY_TITLE_MAX_LENGTH} characters`);
  }
  const sentences = parseSentences(record.sentences);
  const length = countEnglishWords(storyText(sentences));
  if (length < STORY_LENGTH.min || length > STORY_LENGTH.max) {
    throw new Error(
      `the story has ${length} English words; it must have ${STORY_LENGTH.min}–${STORY_LENGTH.max}`,
    );
  }
  return { title, sentences };
}

function missingWordsPrompt(
  story: GeneratedPracticeStory,
  words: readonly string[],
): string | undefined {
  const text = storyText(story.sentences);
  const missing = words.filter((word) => findWordForm(text, word) === undefined);
  return missing.length > 0 ? buildPracticeStoryMissingWordsPrompt(missing) : undefined;
}

/**
 * Asks the model for a 120–220-word story (CEFR B1–B2, every sentence with its Simplified Chinese
 * translation) that uses each of 5–20 distinct words or a regular inflection of it. Words still
 * missing get one follow-up request naming them; whatever comes back then is accepted, because
 * irregular forms the model may have used are not recognised. Rejects before any request when
 * the word count is out of range; cancellation rejects with an error `isCancelledError` accepts.
 */
export async function generatePracticeStory(
  words: string[],
  model: AIModel,
  options?: PracticeAiOptions,
): Promise<GeneratedPracticeStory> {
  const targets = uniqueByWordKey(
    words.map((word) => word.trim()),
    (word) => word,
  );
  const { min, max } = PRACTICE_LIMITS.storyPromptWords;
  if (targets.length < min || targets.length > max) {
    throw new Error(`生成故事需要 ${min}–${max} 个不同的单词`);
  }
  return await runPracticeJsonTask(
    {
      model,
      messages: buildPracticeStoryMessages(targets),
      runningMessage: '正在生成练习故事...',
      doneMessage: '练习故事已生成',
      parse: parseStory,
      followUp: (story) => missingWordsPrompt(story, targets),
    },
    options,
  );
}
