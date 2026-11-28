import type { LearnerWordItem, PagedResult } from '../../../src/models/practice';
import { toWordKey } from '../../../src/shared/practice-words';
import { getPool } from '../../database';
import { buildLearnerWordItems } from '../books/word-payload';
import { LEARNER_DEFINITION_SQL } from '../books/word-payload-meaning';

/**
 * 针对 `learner_words lw` 的 WHERE 条件（用 AND 连接）和它们绑定的参数（按 $1、$2… 的顺序）。
 * 错词本、生词本、掌握清单共用这一套拼法；条件里的 SQL 只来自代码常量，用户输入一律走参数。
 */
export interface WordFilter {
  conditions: string[];
  values: unknown[];
}

/** 一页：第 `page` 页（从 1 起），每页 `pageSize` 行，跳过前 `offset` 行。 */
export interface PageWindow {
  page: number;
  pageSize: number;
  offset: number;
}

const LIKE_SPECIAL_CHARACTERS = /[\\%_]/g;

export function newWordFilter(condition: string): WordFilter {
  return { conditions: [condition], values: [] };
}

/** 把值登记为下一个参数，返回它的占位符（`$3`）。 */
export function bindValue(filter: WordFilter, value: unknown): string {
  filter.values.push(value);
  return `$${filter.values.length}`;
}

/** “包含这段文字”的 LIKE 模式；文字里的 `%`、`_`、`\` 按字面匹配。 */
function containsPattern(text: string): string {
  return `%${text.replace(LIKE_SPECIAL_CHARACTERS, '\\$&')}%`;
}

/**
 * 搜索词 q：单词（按 word_key 规范化后比较）或列表显示的释义（LEARNER_DEFINITION_SQL：
 * 自定义释义优先——有词书收录时取最新词书条目的，否则取学习记录里的副本——再是词典释义）包含 q。
 * q 为空时不加条件。
 */
export function addTextSearch(filter: WordFilter, q: string | undefined): void {
  if (!q) return;
  const key = bindValue(filter, containsPattern(toWordKey(q)));
  const text = bindValue(filter, containsPattern(q));
  filter.conditions.push(
    `(lw.word_key LIKE ${key}::text OR ${LEARNER_DEFINITION_SQL} ILIKE ${text}::text)`,
  );
}

export function whereClause(filter: WordFilter): string {
  return filter.conditions.join(' AND ');
}

/**
 * 一条语句同时取出符合条件的总行数和按 `orderBy` 排好的一页 word_key。
 * `orderBy` 是代码里的常量（例如 `lw.last_wrong_at DESC, lw.word_key`，或抽样用的 `random()`）。
 */
async function loadKeyPage(
  filter: WordFilter,
  orderBy: string,
  window: { limit: number; offset: number },
): Promise<{ total: number; keys: string[] }> {
  const where = whereClause(filter);
  const count = filter.values.length;
  const { rows } = await getPool().query<{ total: number; keys: string[] }>(
    `SELECT (SELECT count(*)::int FROM learner_words lw WHERE ${where}) AS total,
            ARRAY(SELECT lw.word_key FROM learner_words lw WHERE ${where}
                   ORDER BY ${orderBy} LIMIT $${count + 1}::int OFFSET $${count + 2}::int) AS keys`,
    [...filter.values, window.limit, window.offset],
  );
  const row = rows[0];
  return { total: row?.total ?? 0, keys: row?.keys ?? [] };
}

/** 选出一页单词，再由词书模块补全成列表项（保持顺序）。 */
export async function loadItemPage(
  filter: WordFilter,
  orderBy: string,
  page: PageWindow,
): Promise<PagedResult<LearnerWordItem>> {
  const { total, keys } = await loadKeyPage(filter, orderBy, {
    limit: page.pageSize,
    offset: page.offset,
  });
  const items = keys.length > 0 ? await buildLearnerWordItems(keys) : [];
  return { items, total, page: page.page, pageSize: page.pageSize };
}
