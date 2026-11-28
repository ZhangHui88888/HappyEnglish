import type {
  LearnerWordItem,
  MasteryLevel,
  MasteryList,
  PagedResult,
} from '../../../src/models/practice';
import { getPool } from '../../database';
import { addTextSearch, loadItemPage, newWordFilter, type PageWindow } from './word-list-query';

/** 最近收藏的在前；与部分索引 idx_learner_words_favorite 的顺序一致。 */
const FAVORITE_ORDER = 'lw.favorited_at DESC, lw.word_key';

/** 两个掌握等级（SPEC 6.8）：长期 = is_mastered；短期 = 没掌握但连对至少两次。 */
const MASTERY_LEVELS: Record<MasteryLevel, { condition: string; orderBy: string }> = {
  mastered: { condition: 'lw.is_mastered', orderBy: 'lw.mastered_at DESC, lw.word_key' },
  familiar: {
    condition: 'NOT lw.is_mastered AND lw.streak >= 2',
    orderBy: 'lw.last_seen_at DESC NULLS LAST, lw.word_key',
  },
};

/** GET /words/favorites：生词本，按 (favorited_at DESC, word_key) 分页，可按 q 搜索。 */
export function listFavorites(
  q: string | undefined,
  page: PageWindow,
): Promise<PagedResult<LearnerWordItem>> {
  const sql = newWordFilter('lw.is_favorite');
  addTextSearch(sql, q);
  return loadItemPage(sql, FAVORITE_ORDER, page);
}

/** 两个等级各有多少词（不受搜索词影响，用作页签上的数字）。 */
async function loadMasteryCounts(): Promise<Record<MasteryLevel, number>> {
  const { rows } = await getPool().query<Record<MasteryLevel, number>>(
    `SELECT count(*) FILTER (WHERE ${MASTERY_LEVELS.mastered.condition})::int AS mastered,
            count(*) FILTER (WHERE ${MASTERY_LEVELS.familiar.condition})::int AS familiar
       FROM learner_words lw`,
  );
  return { mastered: rows[0]?.mastered ?? 0, familiar: rows[0]?.familiar ?? 0 };
}

/**
 * GET /words/mastery：一个等级的单词，长期按 (mastered_at DESC, word_key)、短期按
 * (last_seen_at DESC NULLS LAST, word_key) 分页，可按 q 搜索；附带两个等级的总数。
 */
export async function listMastery(
  level: MasteryLevel,
  q: string | undefined,
  page: PageWindow,
): Promise<MasteryList> {
  const { condition, orderBy } = MASTERY_LEVELS[level];
  const sql = newWordFilter(condition);
  addTextSearch(sql, q);
  const result = await loadItemPage(sql, orderBy, page);
  return { ...result, counts: await loadMasteryCounts() };
}
