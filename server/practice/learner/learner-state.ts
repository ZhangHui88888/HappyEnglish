import type { PoolClient } from 'pg';
import type { LearnerWordState, PracticeWordSource } from '../../../src/models/practice';
import { getPool } from '../../database';

/** Anything that runs a query: the pool, or a client inside a transaction. */
type Queryable = Pick<PoolClient, 'query'>;

/**
 * learner_words 列，toLearnerWordState 读的就是这些名字。没有加表别名，可以直接拼进
 * `SELECT … FROM learner_words`；和别的表 JOIN 时请自己写带别名的列（word_key 会重名）。
 */
export const LEARNER_STATE_COLUMNS = [
  'word_key',
  'is_favorite',
  'is_mastered',
  'in_error_book',
  'in_review',
  'correct_count',
  'wrong_count',
  'streak',
  'review_due_date',
].join(', ');

// 只改还没掌握的词：已掌握的词保留原来的 mastered_at，列表顺序不会因为重复标记而变。
const MARK_MASTERED_SQL = `UPDATE learner_words
   SET is_mastered = TRUE, mastered_at = now(), in_review = FALSE, updated_at = now()
 WHERE word_key = ANY($1::text[]) AND NOT is_mastered`;

// 只改已掌握的词：没掌握的词可能正在复习，不能清掉它们的复习卡片。
const UNMARK_MASTERED_SQL = `UPDATE learner_words
   SET is_mastered = FALSE, mastered_at = NULL, review_card = NULL, in_review = FALSE,
       updated_at = now()
 WHERE word_key = ANY($1::text[]) AND is_mastered`;

// 词典里已经不存在的 entry_id 写成 NULL，免得一个失效 id 让整批插入因外键失败。
// 已有的行只补上缺失的 entry_id（建行时词典里还没有这个词），别的列都不动。
const ENSURE_WORDS_SQL = `INSERT INTO learner_words (word_key, headword, entry_id, custom_definition)
SELECT w.word_key, w.headword, e.id, w.custom_definition
  FROM unnest($1::text[], $2::text[], $3::bigint[], $4::text[])
       AS w(word_key, headword, entry_id, custom_definition)
  LEFT JOIN dictionary_entries e ON e.id = w.entry_id
ON CONFLICT (word_key) DO UPDATE SET entry_id = EXCLUDED.entry_id, updated_at = now()
 WHERE learner_words.entry_id IS NULL AND EXCLUDED.entry_id IS NOT NULL`;

function countValue(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function zeroState(wordKey: string): LearnerWordState {
  return {
    wordKey,
    isFavorite: false,
    isMastered: false,
    inErrorBook: false,
    inReview: false,
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
  };
}

/**
 * 把一行 learner_words 转成接口里的学习状态。计数接受数字或数字字符串；
 * reviewDueDate 只在单词正在复习且有到期日时给出（DATE 列由类型解析器返回 'YYYY-MM-DD'）。
 */
export function toLearnerWordState(row: Record<string, unknown>): LearnerWordState {
  const inReview = row.in_review === true;
  const dueDate = row.review_due_date;
  return {
    wordKey: typeof row.word_key === 'string' ? row.word_key : '',
    isFavorite: row.is_favorite === true,
    isMastered: row.is_mastered === true,
    inErrorBook: row.in_error_book === true,
    inReview,
    correctCount: countValue(row.correct_count),
    wrongCount: countValue(row.wrong_count),
    streak: countValue(row.streak),
    ...(inReview && typeof dueDate === 'string' && dueDate ? { reviewDueDate: dueDate } : {}),
  };
}

/**
 * 批量读取学习状态。返回的 Map 按入参顺序（去重后）排列，每个 key 都有值：
 * 还没有学习记录的单词得到全零状态。key 原样使用，不做规范化。
 */
export async function loadLearnerStates(
  wordKeys: string[],
  client?: PoolClient,
): Promise<Map<string, LearnerWordState>> {
  const keys = [...new Set(wordKeys)];
  if (keys.length === 0) return new Map();
  const db: Queryable = client ?? getPool();
  const { rows } = await db.query<Record<string, unknown>>(
    `SELECT ${LEARNER_STATE_COLUMNS} FROM learner_words WHERE word_key = ANY($1::text[])`,
    [keys],
  );
  const found = new Map(rows.map(toLearnerWordState).map((state) => [state.wordKey, state]));
  return new Map(keys.map((key) => [key, found.get(key) ?? zeroState(key)]));
}

/** 一个词的学习状态；没有记录时是全零状态。 */
export async function loadLearnerState(
  wordKey: string,
  client?: PoolClient,
): Promise<LearnerWordState> {
  const states = await loadLearnerStates([wordKey], client);
  return states.get(wordKey) ?? zeroState(wordKey);
}

/**
 * 为还没有学习记录的单词插入 learner_words 行（headword、entry_id、custom_definition 按给定值），
 * 已有的行只在 entry_id 为空、而这次给了有效 entryId 时补上它，其余保持不变；不设置 first_seen_*
 * （由答题记录负责）。同一个 wordKey 只取第一次出现的值，空 wordKey 跳过；空的 headword 用
 * wordKey 代替，空的 customDefinition 存 NULL。
 */
export async function ensureLearnerWords(
  words: PracticeWordSource[],
  client: PoolClient,
): Promise<void> {
  const unique = new Map<string, PracticeWordSource>();
  for (const word of words) {
    if (word.wordKey && !unique.has(word.wordKey)) unique.set(word.wordKey, word);
  }
  if (unique.size === 0) return;
  const rows = [...unique.values()];
  await client.query(ENSURE_WORDS_SQL, [
    rows.map((word) => word.wordKey),
    rows.map((word) => word.headword || word.wordKey),
    rows.map((word) => word.entryId ?? null),
    rows.map((word) => word.customDefinition || null),
  ]);
}

/**
 * 批量标记或取消“已掌握”（SPEC 6.7 的手动规则），返回实际改动的行数。
 * 标记：is_mastered、mastered_at = now()、移出复习，只作用于还没掌握的词；
 * 取消：清掉 mastered_at 和复习卡片、移出复习，只作用于已掌握的词。没有记录的词不会被创建。
 */
export async function setMasteryForKeys(
  wordKeys: string[],
  mastered: boolean,
  client?: PoolClient,
): Promise<number> {
  if (wordKeys.length === 0) return 0;
  const db: Queryable = client ?? getPool();
  const result = await db.query(mastered ? MARK_MASTERED_SQL : UNMARK_MASTERED_SQL, [wordKeys]);
  return result.rowCount ?? 0;
}
