import type { ErrorWordQuery, LearnerWordItem, PagedResult } from '../../../src/models/practice';
import { getPool } from '../../database';
import { HttpError } from '../../http-helpers';
import { readErrorWordFilter, type ErrorWordFilter } from './learner-input';
import {
  addTextSearch,
  bindValue,
  loadItemPage,
  newWordFilter,
  whereClause,
  type PageWindow,
  type WordFilter,
} from './word-list-query';

/** 最近答错的在前；与部分索引 idx_learner_words_error 的顺序一致。 */
const ERROR_ORDER = 'lw.last_wrong_at DESC, lw.word_key';

/** “这个词属于该词书 / 章节”：按 word_book_items 判断，与 last_wrong_book / chapter 无关。 */
function belongsTo(column: 'book_id' | 'chapter_id'): (placeholder: string) => string {
  return (placeholder) =>
    `EXISTS (SELECT 1 FROM word_book_items wbi WHERE wbi.${column} = ${placeholder}::bigint ` +
    'AND wbi.word_key = lw.word_key)';
}

const FILTER_CONDITIONS: ReadonlyArray<
  [Exclude<keyof ErrorWordFilter, 'q'>, (placeholder: string) => string]
> = [
  ['bookId', belongsTo('book_id')],
  ['chapterId', belongsTo('chapter_id')],
  ['mode', (placeholder) => `lw.last_wrong_mode = ${placeholder}::text`],
  ['minWrong', (placeholder) => `lw.wrong_count >= ${placeholder}::int`],
  ['from', (placeholder) => `lw.last_wrong_date >= ${placeholder}::date`],
  ['to', (placeholder) => `lw.last_wrong_date <= ${placeholder}::date`],
];

/** 错词本唯一的一套 SQL 筛选，GET /words/errors 和 findErrorWordKeys 共用。 */
export function errorWordFilter(filter: ErrorWordFilter): WordFilter {
  const sql = newWordFilter('lw.in_error_book');
  addTextSearch(sql, filter.q);
  for (const [field, condition] of FILTER_CONDITIONS) {
    const value = filter[field];
    if (value !== undefined) sql.conditions.push(condition(bindValue(sql, value)));
  }
  return sql;
}

/**
 * GET /words/errors：按 (last_wrong_at DESC, word_key) 分页；给了 `sample` 时改为随机抽
 * `sample` 行，作为第 1 页返回，total 仍是符合条件的总行数。
 */
export function listErrorWords(
  filter: ErrorWordFilter,
  page: PageWindow,
  sample?: number,
): Promise<PagedResult<LearnerWordItem>> {
  const sql = errorWordFilter(filter);
  return sample === undefined
    ? loadItemPage(sql, ERROR_ORDER, page)
    : loadItemPage(sql, 'random()', { page: 1, pageSize: sample, offset: 0 });
}

/**
 * 错词本里符合筛选条件的单词，按 (last_wrong_at DESC, word_key) 排序，最多 `limit` 个。
 * 与 GET /words/errors 使用同一套筛选规则（忽略 page / pageSize / sample）。筛选值在这里校验，
 * 调用方可以直接传请求体里的 errorFilter 对象：它不是对象或值不合法时抛
 * HttpError(400, 'validation_failed')。
 */
export async function findErrorWordKeys(filter: ErrorWordQuery, limit: number): Promise<string[]> {
  if (typeof filter !== 'object' || filter === null || Array.isArray(filter)) {
    throw new HttpError(400, 'validation_failed', 'errorFilter 必须是 JSON 对象');
  }
  if (!Number.isFinite(limit) || limit < 1) return [];
  const sql = errorWordFilter(readErrorWordFilter((field) => filter[field]));
  const limitParam = bindValue(sql, Math.floor(limit));
  const { rows } = await getPool().query<{ word_key: string }>(
    `SELECT lw.word_key FROM learner_words lw WHERE ${whereClause(sql)}
      ORDER BY ${ERROR_ORDER} LIMIT ${limitParam}::int`,
    sql.values,
  );
  return rows.map((row) => row.word_key);
}

/** 移出错词本（last_wrong_* 保留作为历史），返回实际移出的单词数。 */
export async function removeErrorWords(wordKeys: string[]): Promise<number> {
  if (wordKeys.length === 0) return 0;
  const result = await getPool().query(
    `UPDATE learner_words SET in_error_book = FALSE, updated_at = now()
      WHERE in_error_book AND word_key = ANY($1::text[])`,
    [wordKeys],
  );
  return result.rowCount ?? 0;
}
