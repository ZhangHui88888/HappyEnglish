import { BUILTIN_BOOK_TAGS, PRACTICE_LIMITS } from '../../../src/constants/practice';
import type {
  RechapterInput,
  WordBookChapterInput,
  WordBookInput,
  WordOrder,
} from '../../../src/models/practice';
import {
  HttpError,
  intInRange,
  optionalString,
  requiredString,
  stringArray,
} from '../../http-helpers';

/** Validation of the request bodies of the books endpoints (400 `validation_failed`). */

/** `PATCH /books/:id`: only the fields that were sent. */
export interface BookPatch {
  title?: string;
  description?: string;
  inLibrary?: boolean;
}

const DESCRIPTION_LENGTH = PRACTICE_LIMITS.bookDescriptionLength;
const WORD_ORDERS: readonly string[] = ['frequency', 'alphabet', 'shuffle', 'original'];

function invalid(message: string): HttpError {
  return new HttpError(400, 'validation_failed', message);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function wordsPerChapter(value: unknown): number {
  const { min, max } = PRACTICE_LIMITS.wordsPerChapter;
  return intInRange(value, 'wordsPerChapter', min, max);
}

function chapterBlock(value: unknown, index: number): WordBookChapterInput {
  if (!isObject(value) || typeof value.text !== 'string') {
    throw invalid(`chapters[${index}] 必须是带 text 字符串的对象`);
  }
  const title = optionalString(
    value.title,
    `chapters[${index}].title`,
    PRACTICE_LIMITS.bookTitleLength,
  );
  return { ...(title ? { title } : {}), text: value.text };
}

function chapterBlocks(value: unknown): WordBookChapterInput[] {
  if (!Array.isArray(value)) throw invalid('chapters 必须是数组');
  if (value.length > PRACTICE_LIMITS.bookEntries) throw invalid('chapters 的块数过多');
  return value.map(chapterBlock);
}

/** `WordBookInput` of POST / PUT: title 1–80, words per chapter 5–500, blocks `{ title?, text }`. */
export function parseBookInput(body: Record<string, unknown>): WordBookInput {
  const description = optionalString(body.description, 'description', DESCRIPTION_LENGTH);
  return {
    title: requiredString(body.title, 'title', PRACTICE_LIMITS.bookTitleLength),
    ...(description ? { description } : {}),
    wordsPerChapter: wordsPerChapter(body.wordsPerChapter),
    chapters: chapterBlocks(body.chapters),
  };
}

function skipTags(value: unknown): string[] {
  const tags = stringArray(value, 'skipTags', BUILTIN_BOOK_TAGS.length);
  if (!tags.every((tag) => BUILTIN_BOOK_TAGS.includes(tag))) {
    throw invalid('skipTags 只能包含考试标签');
  }
  return [...new Set(tags)];
}

/** `RechapterInput`; which orders fit which kind of book is checked by the service. */
export function parseRechapterInput(body: Record<string, unknown>): RechapterInput {
  const { wordOrder } = body;
  if (typeof wordOrder !== 'string' || !WORD_ORDERS.includes(wordOrder)) {
    throw invalid('wordOrder 必须是 frequency、alphabet、shuffle 或 original');
  }
  return {
    wordsPerChapter: wordsPerChapter(body.wordsPerChapter),
    wordOrder: wordOrder as WordOrder,
    ...(body.skipTags !== undefined ? { skipTags: skipTags(body.skipTags) } : {}),
  };
}

function booleanField(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw invalid(`${field} 必须是布尔值`);
  return value;
}

/** `{ title?, description?, inLibrary? }`; an empty description clears it. */
export function parseBookPatch(body: Record<string, unknown>): BookPatch {
  const description = optionalString(body.description, 'description', DESCRIPTION_LENGTH);
  return {
    ...(body.title !== undefined
      ? { title: requiredString(body.title, 'title', PRACTICE_LIMITS.bookTitleLength) }
      : {}),
    ...(description !== undefined ? { description } : {}),
    ...(body.inLibrary !== undefined
      ? { inLibrary: booleanField(body.inLibrary, 'inLibrary') }
      : {}),
  };
}
