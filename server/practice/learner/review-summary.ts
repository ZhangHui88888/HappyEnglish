import type { ReviewSummary } from '../../../src/models/practice';
import { getPool } from '../../database';

interface SummaryRow {
  in_review: number;
  due_now: number;
  next_due_date: string | null;
  reviewed_today: number;
}

// “到期”= 在复习中且到期日不晚于客户端的本地日期；“今天复习过”= 今天的复习课里
// 有结果（word_outcome）的不同单词数（SPEC 6.8）。
const SUMMARY_SQL = `SELECT
  count(*) FILTER (WHERE lw.in_review)::int AS in_review,
  count(*) FILTER (WHERE lw.in_review AND lw.review_due_date <= $1::date)::int AS due_now,
  min(lw.review_due_date) FILTER (WHERE lw.in_review AND lw.review_due_date > $1::date)
    AS next_due_date,
  (SELECT count(DISTINCT a.word_key)::int
     FROM practice_attempts a
     JOIN practice_sessions s ON s.id = a.session_id
    WHERE s.kind = 'review' AND a.word_outcome IS NOT NULL AND a.local_date = $1::date)
    AS reviewed_today
FROM learner_words lw`;

/** GET /review/summary：nextDueDate 只在现在没有到期的词时给出。 */
export async function getReviewSummary(
  localDate: string,
  dailyLimit: number,
): Promise<ReviewSummary> {
  const { rows } = await getPool().query<SummaryRow>(SUMMARY_SQL, [localDate]);
  const row = rows[0];
  const dueNow = row?.due_now ?? 0;
  const reviewedToday = row?.reviewed_today ?? 0;
  const nextDueDate = dueNow === 0 ? row?.next_due_date : null;
  return {
    inReview: row?.in_review ?? 0,
    dueNow,
    reviewedToday,
    remainingToday: Math.max(0, dailyLimit - reviewedToday),
    ...(nextDueDate ? { nextDueDate } : {}),
  };
}

/** POST /review/clear：把所有词移出复习（卡片保留），返回移出的单词数。 */
export async function clearReview(): Promise<number> {
  const result = await getPool().query(
    'UPDATE learner_words SET in_review = FALSE, updated_at = now() WHERE in_review',
  );
  return result.rowCount ?? 0;
}
