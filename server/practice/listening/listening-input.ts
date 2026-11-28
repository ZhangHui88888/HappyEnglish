import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import type { DictionaryAccent } from '../../../src/models/learning';
import type {
  ComprehensionRating,
  DictationInput,
  ListeningSource,
} from '../../../src/models/practice-listening';
import { HttpError, localDateParam, requiredInt, requiredString } from '../../http-helpers';
import type { ChapterImportInput } from './chapter-import';

/** 精听接口的入参解析；不合法一律 400 validation_failed（文本超长为 text_too_long）。 */

const SOURCES: readonly ListeningSource[] = ['chapter', 'custom', 'story'];
const RATINGS: readonly ComprehensionRating[] = ['understood', 'fuzzy', 'lost'];
const ACCENTS: readonly DictionaryAccent[] = ['en-GB', 'en-US'];
const TITLE_MAX_LENGTH = PRACTICE_LIMITS.materialTitleLength;
/** 小说的书 id、章节 id（字符串 id，通常是 uuid 或 8 位十六进制）。 */
const NOVEL_ID_MAX_LENGTH = 200;
/** 一句听写最多接收的字符数（句子本身不超过 300 个字符）。 */
const DICTATION_INPUT_MAX_LENGTH = PRACTICE_LIMITS.dictationInputLength;
const SENTENCE_IDS_MAX = 500;

function invalid(message: string): HttpError {
  return new HttpError(400, 'validation_failed', message);
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  const match = allowed.find((item) => item === value);
  if (match === undefined) throw invalid(`${field} 必须是 ${allowed.join(' / ')} 之一`);
  return match;
}

function optionalBoolean(value: unknown, field: string): boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') throw invalid(`${field} 必须是布尔值`);
  return value;
}

/** 路径里的数字 id（路由正则已保证是数字）。 */
export function pathId(params: string[]): number {
  return requiredInt(params[0], 'id');
}

export function parseSourceFilter(url: URL): ListeningSource | undefined {
  const source = url.searchParams.get('source');
  return source ? oneOf(source, SOURCES, 'source') : undefined;
}

export function parseCandidateBookId(url: URL): string | undefined {
  const bookId = url.searchParams.get('bookId')?.trim();
  if (!bookId) return undefined;
  return requiredString(bookId, 'bookId', NOVEL_ID_MAX_LENGTH);
}

export function parseTitle(body: Record<string, unknown>): string {
  return requiredString(body.title, 'title', TITLE_MAX_LENGTH);
}

/** 粘贴的英文：去掉首尾空白后 1–20 000 个字符。 */
export function parseCustomMaterial(body: Record<string, unknown>): {
  title: string;
  text: string;
} {
  const title = parseTitle(body);
  if (typeof body.text !== 'string') throw invalid('text 必须是字符串');
  const text = body.text.trim();
  if (!text) throw invalid('text 不能为空');
  if (text.length > PRACTICE_LIMITS.materialTextLength) {
    throw new HttpError(
      400,
      'text_too_long',
      `text 不能超过 ${PRACTICE_LIMITS.materialTextLength} 个字符`,
    );
  }
  return { title, text };
}

export function parseChapterImport(body: Record<string, unknown>): ChapterImportInput {
  return {
    bookId: requiredString(body.bookId, 'bookId', NOVEL_ID_MAX_LENGTH),
    chapterId: requiredString(body.chapterId, 'chapterId', NOVEL_ID_MAX_LENGTH),
    replace: optionalBoolean(body.replace, 'replace') ?? false,
  };
}

export function parseRating(body: Record<string, unknown>): ComprehensionRating {
  return oneOf(body.rating, RATINGS, 'rating');
}

/** 听写输入可以为空串（什么都没听出来也是一次听写）。 */
export function parseDictation(body: Record<string, unknown>): DictationInput {
  if (typeof body.input !== 'string') throw invalid('input 必须是字符串');
  const input = body.input.trim();
  if (input.length > DICTATION_INPUT_MAX_LENGTH) {
    throw invalid(`input 不能超过 ${DICTATION_INPUT_MAX_LENGTH} 个字符`);
  }
  const accept = optionalBoolean(body.accept, 'accept');
  return {
    input,
    localDate: localDateParam(body.localDate, 'localDate'),
    ...(accept === undefined ? {} : { accept }),
  };
}

export function parseAccent(url: URL): DictionaryAccent {
  return oneOf(url.searchParams.get('accent'), ACCENTS, 'accent');
}

export function parseSentenceIds(body: Record<string, unknown>): number[] {
  const ids = body.sentenceIds;
  if (!Array.isArray(ids)) throw invalid('sentenceIds 必须是数组');
  if (ids.length > SENTENCE_IDS_MAX) throw invalid(`sentenceIds 不能超过 ${SENTENCE_IDS_MAX} 项`);
  return ids.map((value: unknown) => {
    const id = requiredInt(value, 'sentenceIds');
    if (id < 1) throw invalid('sentenceIds 必须是正整数');
    return id;
  });
}
