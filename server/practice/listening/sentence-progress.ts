import type { PagedResult } from '../../../src/models/practice';
import type {
  ComprehensionRating,
  DictationInput,
  DictationResult,
  ListeningSentence,
  SentenceErrorItem,
} from '../../../src/models/practice-listening';
import { diffSentence, materialNames } from '../../../src/shared/sentence-diff';
import { getPool } from '../../database';
import { HttpError } from '../../http-helpers';
import {
  SENTENCE_COLUMNS,
  toListeningSentence,
  toSentenceErrorItem,
  type SentenceErrorRow,
  type SentenceRow,
} from './listening-rows';

/** 句子的评分与听写；两者都会刷新所属材料的 last_studied_at（同一条语句里）。 */

const TOUCH_MATERIAL_SQL = `studied AS (
  UPDATE listening_materials m SET last_studied_at = now()
  FROM updated WHERE m.id = updated.material_id
)`;

const RATE_SQL = `
WITH updated AS (
  UPDATE listening_sentences s SET rating = $2, rated_at = now()
  WHERE s.id = $1
  RETURNING ${SENTENCE_COLUMNS}, s.material_id
), ${TOUCH_MATERIAL_SQL}
SELECT * FROM updated`;

/**
 * accept（“算我对”）把这次的正确率记为 1；它修正的是上一次听写，所以句子已经听写过时
 * dictation_attempts 不再加 1。正确率 < 1 进句子错题本，= 1 移出。
 */
const DICTATE_SQL = `
WITH updated AS (
  UPDATE listening_sentences s SET
    dictation_attempts = s.dictation_attempts
      + CASE WHEN $5::boolean AND s.dictation_attempts > 0 THEN 0 ELSE 1 END,
    dictation_best = GREATEST(s.dictation_best, $2::real),
    dictation_last = $2::real,
    last_input = $3,
    dictated_at = now(),
    dictated_date = $4::date,
    in_error_book = $2::real < 1
  WHERE s.id = $1
  RETURNING ${SENTENCE_COLUMNS}, s.material_id
), ${TOUCH_MATERIAL_SQL}
SELECT * FROM updated`;

/** 句子原文，以及整份材料的全部句子（用来认出人名）。 */
const DICTATION_TARGET_SQL = `
SELECT s.text_en,
  ARRAY(
    SELECT o.text_en FROM listening_sentences o
    WHERE o.material_id = s.material_id ORDER BY o.ordinal
  ) AS material_texts
FROM listening_sentences s
WHERE s.id = $1`;

const ERRORS_SQL = `
SELECT ${SENTENCE_COLUMNS}, s.material_id::int AS material_id, m.title AS material_title,
  s.dictated_at, s.dictated_date
FROM listening_sentences s
JOIN listening_materials m ON m.id = s.material_id
WHERE s.in_error_book
ORDER BY s.dictated_at DESC, s.id
LIMIT $1 OFFSET $2`;

function sentenceNotFound(id: number): HttpError {
  return new HttpError(404, 'sentence_not_found', `句子 ${id} 不存在`);
}

async function updateSentence(sql: string, values: unknown[]): Promise<ListeningSentence> {
  const { rows } = await getPool().query<SentenceRow>(sql, values);
  const row = rows[0];
  if (!row) throw sentenceNotFound(Number(values[0]));
  return toListeningSentence(row);
}

export function rateSentence(id: number, rating: ComprehensionRating): Promise<ListeningSentence> {
  return updateSentence(RATE_SQL, [id, rating]);
}

/** 服务端算差异（材料人名作为“给出”词），记下这次听写并返回差异。 */
export async function dictateSentence(id: number, input: DictationInput): Promise<DictationResult> {
  const { rows } = await getPool().query<{ text_en: string; material_texts: string[] }>(
    DICTATION_TARGET_SQL,
    [id],
  );
  const target = rows[0];
  if (!target) throw sentenceNotFound(id);
  const diff = diffSentence(target.text_en, input.input, materialNames(target.material_texts));
  const accuracy = input.accept ? 1 : diff.accuracy;
  const sentence = await updateSentence(DICTATE_SQL, [
    id,
    accuracy,
    input.input,
    input.localDate,
    input.accept ?? false,
  ]);
  return { sentence, diff };
}

/** 朗读用的句子英文。 */
export async function loadSentenceText(id: number): Promise<string> {
  const { rows } = await getPool().query<{ text_en: string }>(
    'SELECT text_en FROM listening_sentences WHERE id = $1',
    [id],
  );
  const row = rows[0];
  if (!row) throw sentenceNotFound(id);
  return row.text_en;
}

/** 句子错题本，最近听写的在前。 */
export async function listSentenceErrors(page: {
  page: number;
  pageSize: number;
  offset: number;
}): Promise<PagedResult<SentenceErrorItem>> {
  const pool = getPool();
  const [items, count] = await Promise.all([
    pool.query<SentenceErrorRow>(ERRORS_SQL, [page.pageSize, page.offset]),
    pool.query<{ total: number }>(
      'SELECT count(*)::int AS total FROM listening_sentences WHERE in_error_book',
    ),
  ]);
  return {
    items: items.rows.map(toSentenceErrorItem),
    total: count.rows[0]?.total ?? 0,
    page: page.page,
    pageSize: page.pageSize,
  };
}

/** 把句子移出错题本，返回实际移出的条数。 */
export async function removeSentenceErrors(ids: number[]): Promise<number> {
  if (!ids.length) return 0;
  const result = await getPool().query(
    'UPDATE listening_sentences SET in_error_book = FALSE WHERE id = ANY($1::bigint[]) AND in_error_book',
    [ids],
  );
  return result.rowCount ?? 0;
}
