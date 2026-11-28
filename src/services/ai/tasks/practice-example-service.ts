import { PRACTICE_LIMITS } from 'src/constants/practice';
import { toWordKey } from 'src/shared/practice-words';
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
  buildPracticeExamplesMessages,
  EXAMPLE_MAX_WORDS,
} from 'src/services/ai/tasks/prompts/practice-examples';
import type { AIModel } from 'src/services/ai/types/ai-model';

export interface PracticeExampleRequest {
  word: string;
  /** Meaning to illustrate (e.g. the short Chinese definition); omitted = any common meaning. */
  meaning?: string;
}

/**
 * One generated example. `word` is the requested word as given; `match` is the exact text of
 * `en` that uses it, ready for `ExampleInput.match` (`PUT /api/practice/examples`).
 */
export interface GeneratedPracticeExample {
  word: string;
  en: string;
  zh: string;
  match: string;
}

/** Meanings are hints for the model; long dictionary definitions are cut. */
const MEANING_MAX_LENGTH = 100;

function cleanRequest(item: PracticeExampleRequest): PracticeExampleRequest {
  const word = item.word.trim();
  const meaning = (item.meaning ?? '').replace(/\s+/g, ' ').trim().slice(0, MEANING_MAX_LENGTH);
  return meaning ? { word, meaning } : { word };
}

/** An example that passes every rule, or undefined (it is then dropped). */
function validExample(
  reply: Record<string, unknown>,
  word: string,
): GeneratedPracticeExample | undefined {
  const en = jsonText(reply, 'en');
  const zh = jsonText(reply, 'zh');
  const maxLength = PRACTICE_LIMITS.exampleLength;
  if (!en || !zh || en.length > maxLength || zh.length > maxLength) return undefined;
  if (countEnglishWords(en) > EXAMPLE_MAX_WORDS) return undefined;
  const match = findWordForm(en, word);
  return match === undefined ? undefined : { word, en, zh, match };
}

/** Only a reply that is not a JSON array is retried; invalid items are dropped. */
function parseExamples(
  text: string,
  requests: readonly PracticeExampleRequest[],
): GeneratedPracticeExample[] {
  const value = extractJson(text, 'array');
  if (!Array.isArray(value)) throw new Error('the reply must be one JSON array');
  const replies = value.filter(isJsonObject);
  return requests.flatMap((request) => {
    const key = toWordKey(request.word);
    const example = replies
      .filter((reply) => toWordKey(jsonText(reply, 'word')) === key)
      .map((reply) => validExample(reply, request.word))
      .find((item) => item !== undefined);
    return example ? [example] : [];
  });
}

/**
 * Asks the model for one example sentence (CEFR B1–B2, at most 18 words, with a Simplified
 * Chinese translation) for each of at most 20 distinct words. Examples that break a rule (too
 * long, missing translation, word or a regular inflection of it not used as a whole word,
 * unknown word) are dropped, so the result may be shorter than the request; it keeps the
 * request order. Rejects before any request when there are no words or more than 20.
 */
export async function generatePracticeExamples(
  items: PracticeExampleRequest[],
  model: AIModel,
  options?: PracticeAiOptions,
): Promise<GeneratedPracticeExample[]> {
  const requests = uniqueByWordKey(items.map(cleanRequest), (item) => item.word);
  const max = PRACTICE_LIMITS.aiExampleWords;
  if (requests.length === 0 || requests.length > max) {
    throw new Error(`生成例句需要 1–${max} 个不同的单词`);
  }
  return await runPracticeJsonTask(
    {
      model,
      messages: buildPracticeExamplesMessages(requests),
      runningMessage: '正在生成练习例句...',
      doneMessage: '练习例句已生成',
      parse: (text) => parseExamples(text, requests),
    },
    options,
  );
}
