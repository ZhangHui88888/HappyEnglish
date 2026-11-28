import { PRACTICE_LIMITS, WORD_STEP_MODES } from '../../../src/constants/practice';
import type { ErrorWordQuery, MasteryLevel, WordStepMode } from '../../../src/models/practice';
import { toWordKey } from '../../../src/shared/practice-words';
import {
  HttpError,
  intInRange,
  localDateParam,
  optionalString,
  stringArray,
} from '../../http-helpers';

// 学习记录接口的入参校验。全部是纯函数：失败一律抛 HttpError(400, 'validation_failed')，
// message 只进日志。查询串的值（string | null）和 JSON 的值都能直接传进来。

/** ErrorWordQuery 里的错词本筛选字段（不含分页和抽样）。 */
export type ErrorWordFilter = Omit<ErrorWordQuery, 'sample' | 'page' | 'pageSize'>;

/** 指定一个词的三种方式，只取其一：word_key、词典词条、以前没出现过的单词原文。 */
export type WordTarget = { wordKey: string } | { entryId: number } | { headword: string };

/** 批量标熟：一组 word_key，或一章的全部单词。 */
export type BulkMasteryTarget = { wordKeys: string[] } | { chapterId: number };

export interface FavoriteRequest {
  target: WordTarget;
  favorite: boolean;
  /** 收藏并加入复习时新卡片的到期日（客户端本地日期）；不加入复习时省略。 */
  reviewDate?: string;
}

const MAX_ID = Number.MAX_SAFE_INTEGER;
/** PostgreSQL INTEGER 的上限（wrong_count 是 INTEGER）。 */
const MAX_INTEGER = 2_147_483_647;
const MAX_SEARCH_LENGTH = 100;
const MAX_WORD_LENGTH = 200;
const DEFAULT_DAILY_LIMIT = 100;
const MASTERY_LEVELS: readonly MasteryLevel[] = ['mastered', 'familiar'];
const HAS_LETTER = /\p{L}/u;

function invalid(message: string): HttpError {
  return new HttpError(400, 'validation_failed', message);
}

function isPresent(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '';
}

/** 可选整数，闭区间 [min, max]；缺失（undefined / null / 空串）返回 undefined。 */
export function optionalInt(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number | undefined {
  return isPresent(value) ? intInRange(value, field, min, max) : undefined;
}

function optionalDate(value: unknown, field: string): string | undefined {
  return isPresent(value) ? localDateParam(value, field) : undefined;
}

function optionalMode(value: unknown): WordStepMode | undefined {
  if (!isPresent(value)) return undefined;
  const mode = WORD_STEP_MODES.find((candidate) => candidate === value);
  if (!mode) throw invalid('mode 不是有效的答题方式');
  return mode;
}

function requiredBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw invalid(`${field} 必须是布尔值`);
  return value;
}

function optionalBoolean(value: unknown, field: string): boolean {
  return value === undefined || value === null ? false : requiredBoolean(value, field);
}

/** 搜索词 q：去掉首尾空白，最多 100 个字符；空串视为没有搜索。 */
export function searchText(value: unknown): string | undefined {
  return optionalString(value, 'q', MAX_SEARCH_LENGTH) || undefined;
}

/** 错词本筛选条件。`read(field)` 返回字段的原始值（查询串或 JSON）。 */
export function readErrorWordFilter(
  read: (field: keyof ErrorWordFilter) => unknown,
): ErrorWordFilter {
  const q = searchText(read('q'));
  const bookId = optionalInt(read('bookId'), 'bookId', 1, MAX_ID);
  const chapterId = optionalInt(read('chapterId'), 'chapterId', 1, MAX_ID);
  const mode = optionalMode(read('mode'));
  const minWrong = optionalInt(read('minWrong'), 'minWrong', 0, MAX_INTEGER);
  const from = optionalDate(read('from'), 'from');
  const to = optionalDate(read('to'), 'to');
  return {
    ...(q ? { q } : {}),
    ...(bookId !== undefined ? { bookId } : {}),
    ...(chapterId !== undefined ? { chapterId } : {}),
    ...(mode ? { mode } : {}),
    ...(minWrong !== undefined ? { minWrong } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}

export function readMasteryLevel(value: unknown): MasteryLevel {
  const level = MASTERY_LEVELS.find((candidate) => candidate === value);
  if (!level) throw invalid('level 必须是 mastered 或 familiar');
  return level;
}

/** 请求体里的 word_key 数组：规范化、去掉空值和重复。 */
export function readWordKeys(value: unknown, maxItems: number): string[] {
  const keys = stringArray(value, 'wordKeys', maxItems).map(toWordKey);
  return [...new Set(keys.filter((key) => key !== ''))];
}

/** 查询串里逗号分隔的 word_key（GET /words/states）：规范化、去重，最多 200 个。 */
export function readKeyList(value: string | null): string[] {
  const keys = (value ?? '').split(',').map(toWordKey);
  const unique = [...new Set(keys.filter((key) => key !== ''))];
  if (unique.length > PRACTICE_LIMITS.stateKeys) {
    throw invalid(`keys 不能超过 ${PRACTICE_LIMITS.stateKeys} 个`);
  }
  return unique;
}

/** wordKey 优先，其次 entryId，最后（允许时）headword；都没有算校验失败。 */
function readWordTarget(body: Record<string, unknown>, allowHeadword: boolean): WordTarget {
  const wordKey = toWordKey(optionalString(body.wordKey, 'wordKey', MAX_WORD_LENGTH) ?? '');
  if (wordKey) return { wordKey };
  const entryId = optionalInt(body.entryId, 'entryId', 1, MAX_ID);
  if (entryId !== undefined) return { entryId };
  const headword = allowHeadword
    ? optionalString(body.headword, 'headword', MAX_WORD_LENGTH)
    : undefined;
  if (headword && HAS_LETTER.test(headword)) return { headword };
  throw invalid(allowHeadword ? '需要 wordKey、entryId 或 headword' : '需要 wordKey 或 entryId');
}

export function readFavoriteInput(body: Record<string, unknown>): FavoriteRequest {
  const target = readWordTarget(body, true);
  const favorite = requiredBoolean(body.favorite, 'favorite');
  const addToReview = optionalBoolean(body.addToReview, 'addToReview');
  return {
    target,
    favorite,
    ...(favorite && addToReview ? { reviewDate: localDateParam(body.localDate, 'localDate') } : {}),
  };
}

export function readMasteryInput(body: Record<string, unknown>): {
  target: WordTarget;
  mastered: boolean;
} {
  return {
    target: readWordTarget(body, false),
    mastered: requiredBoolean(body.mastered, 'mastered'),
  };
}

export function readBulkMasteryInput(body: Record<string, unknown>): {
  target: BulkMasteryTarget;
  mastered: boolean;
} {
  const mastered = requiredBoolean(body.mastered, 'mastered');
  const chapterId = optionalInt(body.chapterId, 'chapterId', 1, MAX_ID);
  const hasKeys = body.wordKeys !== undefined && body.wordKeys !== null;
  if (hasKeys === (chapterId !== undefined)) {
    throw invalid('wordKeys 和 chapterId 必须给且只能给一个');
  }
  const target: BulkMasteryTarget =
    chapterId !== undefined
      ? { chapterId }
      : { wordKeys: readWordKeys(body.wordKeys, PRACTICE_LIMITS.selectionWordKeys) };
  return { target, mastered };
}

/** 导入的词典词条 id：正整数，最多 20 000 个。 */
export function readEntryIds(value: unknown): number[] {
  if (!Array.isArray(value)) throw invalid('entryIds 必须是数组');
  if (value.length > PRACTICE_LIMITS.masteredImportIds) {
    throw invalid(`entryIds 不能超过 ${PRACTICE_LIMITS.masteredImportIds} 个`);
  }
  return value.map((item: unknown) => intInRange(item, 'entryIds', 1, MAX_ID));
}

/** GET /review/summary 的 localDate（必填）和 dailyLimit（10–500，默认 100）。 */
export function readReviewQuery(params: URLSearchParams): {
  localDate: string;
  dailyLimit: number;
} {
  const { min, max } = PRACTICE_LIMITS.reviewDailyLimit;
  return {
    localDate: localDateParam(params.get('localDate'), 'localDate'),
    dailyLimit: intInRange(params.get('dailyLimit'), 'dailyLimit', min, max, DEFAULT_DAILY_LIMIT),
  };
}
