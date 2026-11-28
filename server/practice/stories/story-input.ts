import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import type { StoryInput, StorySentence } from '../../../src/models/practice-plan';
import { toWordKey } from '../../../src/shared/practice-words';
import { HttpError, optionalString, requiredString, stringArray } from '../../http-helpers';
import { hasSpeakableText } from '../listening/sentence-builder';

const TITLE_MAX_LENGTH = PRACTICE_LIMITS.storyTitleLength;
const MODEL_NAME_MAX_LENGTH = PRACTICE_LIMITS.storyModelNameLength;
const WORD_MAX_LENGTH = PRACTICE_LIMITS.storyWordLength;

function invalid(message: string): HttpError {
  return new HttpError(400, 'validation_failed', message);
}

/** 目标词：1–30 个非空字符串，去掉首尾空白；按词键去重，保留第一次出现的写法。 */
function parseWords(value: unknown): string[] {
  const { min, max } = PRACTICE_LIMITS.storyWords;
  const seen = new Set<string>();
  const words: string[] = [];
  for (const item of stringArray(value, 'words', max)) {
    const word = requiredString(item, 'words', WORD_MAX_LENGTH);
    const key = toWordKey(word);
    if (seen.has(key)) continue;
    seen.add(key);
    words.push(word);
  }
  if (words.length < min) throw invalid(`words 至少需要 ${min} 个单词`);
  return words;
}

function parseSentence(value: unknown, index: number): StorySentence {
  const field = `sentences[${index}]`;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalid(`${field} 必须是对象`);
  }
  const { en, zh } = value as Record<string, unknown>;
  const maxLength = PRACTICE_LIMITS.storySentenceLength;
  const text = requiredString(en, `${field}.en`, maxLength);
  // Each sentence becomes a listening sentence as it is: like every listening sentence it needs
  // an English letter or digit, or it can be neither spoken nor dictated.
  if (!hasSpeakableText(text)) throw invalid(`${field}.en 没有英文字母或数字`);
  return { en: text, zh: optionalString(zh, `${field}.zh`, maxLength) ?? '' };
}

/**
 * 句子：1–40 个 `{ en, zh }`；en 必填且含英文字母或数字，两边都不超过 storySentenceLength 个字符；
 * 缺少 zh 记为空串。
 */
function parseSentences(value: unknown): StorySentence[] {
  const { min, max } = PRACTICE_LIMITS.storySentences;
  if (!Array.isArray(value)) throw invalid('sentences 必须是数组');
  if (value.length < min || value.length > max) {
    throw invalid(`sentences 必须有 ${min} 到 ${max} 句`);
  }
  return value.map((item: unknown, index) => parseSentence(item, index));
}

/** `POST /stories` 的请求体校验；失败抛 HttpError(400, 'validation_failed')。 */
export function parseStoryInput(body: Record<string, unknown>): StoryInput {
  return {
    title: requiredString(body.title, 'title', TITLE_MAX_LENGTH),
    words: parseWords(body.words),
    sentences: parseSentences(body.sentences),
    modelName: optionalString(body.modelName, 'modelName', MODEL_NAME_MAX_LENGTH) ?? '',
  };
}
