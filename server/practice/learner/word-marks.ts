import type { PoolClient } from 'pg';
import type { LearnerWordState, PracticeWordSource } from '../../../src/models/practice';
import { getPool, withTransaction } from '../../database';
import { HttpError } from '../../http-helpers';
import { loadWordSourcesByKeys } from '../books/word-payload';
import type { BulkMasteryTarget, FavoriteRequest, WordTarget } from './learner-input';
import { ensureLearnerWords, loadLearnerState, setMasteryForKeys } from './learner-state';
import { newReviewCard } from './review-schedule';
import { resolveWordSource } from './word-target';

// 重复收藏不改 favorited_at，生词本的顺序保持不变；取消收藏时清空。
const FAVORITE_SQL = `UPDATE learner_words
   SET is_favorite = $2::boolean,
       favorited_at = CASE WHEN NOT $2::boolean THEN NULL
                           WHEN is_favorite THEN COALESCE(favorited_at, now())
                           ELSE now() END,
       updated_at = now()
 WHERE word_key = $1::text`;

// 已在复习中的词保留原来的排期（“加入复习”对它没有可加的），已掌握的词不放回复习。
const ADD_TO_REVIEW_SQL = `UPDATE learner_words
   SET in_review = TRUE, review_card = $2::jsonb, review_due_at = $3::timestamptz,
       review_due_date = $4::date, updated_at = now()
 WHERE word_key = $1::text AND NOT is_mastered AND NOT in_review`;

// 章节不存在时没有行；空章节有一行 word_key 为 NULL 的结果。
const CHAPTER_WORDS_SQL = `SELECT wbi.word_key, wbi.headword, wbi.entry_id, wbi.custom_definition
  FROM word_book_chapters c
  LEFT JOIN word_book_items wbi ON wbi.chapter_id = c.id
 WHERE c.id = $1::bigint
 ORDER BY wbi.position`;

interface ChapterItemRow {
  word_key: string | null;
  headword: string | null;
  entry_id: string | null;
  custom_definition: string | null;
}

/**
 * 在一个事务里改一个词：需要时先建学习记录行，执行 `change`，再返回改后的状态。
 * 找词（可能 404）放在事务之前。
 */
async function changeWord(
  target: WordTarget,
  createRow: boolean,
  change: (wordKey: string, client: PoolClient) => Promise<unknown>,
): Promise<LearnerWordState> {
  const source = await resolveWordSource(target);
  return withTransaction(async (client) => {
    if (createRow) await ensureLearnerWords([source], client);
    await change(source.wordKey, client);
    return loadLearnerState(source.wordKey, client);
  });
}

/**
 * PUT /words/favorite：收藏 / 取消收藏。收藏时没有记录就新建；带 reviewDate（加入复习）时，
 * 没掌握、也不在复习中的词得到一张新卡片，到期日是 reviewDate。
 */
export function setFavorite(
  request: FavoriteRequest,
  now: Date = new Date(),
): Promise<LearnerWordState> {
  return changeWord(request.target, request.favorite, async (wordKey, client) => {
    await client.query(FAVORITE_SQL, [wordKey, request.favorite]);
    if (!request.reviewDate) return;
    const { card, dueAt } = newReviewCard(now);
    await client.query(ADD_TO_REVIEW_SQL, [
      wordKey,
      JSON.stringify(card),
      dueAt,
      request.reviewDate,
    ]);
  });
}

/** PUT /words/mastery：手动标熟（没有记录就新建）或取消标熟（SPEC 6.7 的手动规则）。 */
export function setMastery(target: WordTarget, mastered: boolean): Promise<LearnerWordState> {
  return changeWord(target, mastered, (wordKey, client) =>
    setMasteryForKeys([wordKey], mastered, client),
  );
}

function chapterItemSource(row: ChapterItemRow): PracticeWordSource[] {
  if (row.word_key === null) return [];
  return [
    {
      wordKey: row.word_key,
      headword: row.headword ?? row.word_key,
      ...(row.entry_id !== null ? { entryId: Number(row.entry_id) } : {}),
      ...(row.custom_definition ? { customDefinition: row.custom_definition } : {}),
    },
  ];
}

async function chapterSources(chapterId: number): Promise<PracticeWordSource[]> {
  const { rows } = await getPool().query<ChapterItemRow>(CHAPTER_WORDS_SQL, [chapterId]);
  if (rows.length === 0) throw new HttpError(404, 'chapter_not_found', '章节不存在');
  return rows.flatMap(chapterItemSource);
}

function bulkSources(target: BulkMasteryTarget, mastered: boolean): Promise<PracticeWordSource[]> {
  if ('chapterId' in target) return chapterSources(target.chapterId);
  // 取消标熟不会新建记录行，只要 key 就够了。
  if (!mastered) {
    return Promise.resolve(target.wordKeys.map((wordKey) => ({ wordKey, headword: wordKey })));
  }
  return loadWordSourcesByKeys(target.wordKeys);
}

/** POST /words/mastery/bulk：一组词或一章的全部词，返回实际改动的单词数。 */
export async function bulkSetMastery(
  target: BulkMasteryTarget,
  mastered: boolean,
): Promise<number> {
  const sources = await bulkSources(target, mastered);
  if (sources.length === 0) return 0;
  return withTransaction(async (client) => {
    if (mastered) await ensureLearnerWords(sources, client);
    return setMasteryForKeys(
      sources.map((source) => source.wordKey),
      mastered,
      client,
    );
  });
}
