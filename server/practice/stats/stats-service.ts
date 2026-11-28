import type { StatsOverview } from '../../../src/models/practice';
import { getPool } from '../../database';
import {
  buildStatsOverview,
  type CountsRow,
  type DailyStatRow,
  type KindRow,
  type TotalsRow,
} from './stats-overview';

/**
 * GET /stats/overview. Every query is anchored at the client's local date ($1) and the window
 * length ($2); the server clock is never used. Dates are DATE values, so day arithmetic is plain
 * `date ± integer` in SQL.
 */

// The window (local date − days, local date], zero-filled through generate_series.
const DAILY_SQL = `
WITH days AS (
  SELECT $1::date - day_offset AS day FROM generate_series(0, $2::int - 1) AS day_offset
),
attempt_days AS (
  SELECT local_date AS day,
         count(DISTINCT word_key)::int AS words,
         count(*) FILTER (WHERE word_outcome IS NOT NULL)::int AS attempts,
         count(*) FILTER (WHERE word_outcome = 'correct')::int AS correct
    FROM practice_attempts
   WHERE local_date > $1::date - $2::int AND local_date <= $1::date
   GROUP BY local_date
),
new_word_days AS (
  SELECT first_seen_date AS day, count(*)::int AS new_words
    FROM learner_words
   WHERE first_seen_date > $1::date - $2::int AND first_seen_date <= $1::date
   GROUP BY first_seen_date
),
time_days AS (
  SELECT local_date AS day, sum(active_ms)::float8 AS active_ms, sum(sessions)::int AS sessions
    FROM practice_daily_time
   WHERE local_date > $1::date - $2::int AND local_date <= $1::date
   GROUP BY local_date
)
SELECT d.day AS date,
       COALESCE(a.words, 0) AS words,
       COALESCE(n.new_words, 0) AS new_words,
       COALESCE(a.attempts, 0) AS attempts,
       COALESCE(a.correct, 0) AS correct,
       COALESCE(t.active_ms, 0) AS active_ms,
       COALESCE(t.sessions, 0) AS sessions
  FROM days d
  LEFT JOIN attempt_days a ON a.day = d.day
  LEFT JOIN new_word_days n ON n.day = d.day
  LEFT JOIN time_days t ON t.day = d.day
 ORDER BY d.day`;

// Everything up to and including the local date.
const TOTALS_SQL = `
SELECT (SELECT count(DISTINCT word_key)::int FROM practice_attempts WHERE local_date <= $1::date)
         AS words,
       COALESCE(sum(active_ms), 0)::float8 AS active_ms,
       COALESCE(sum(sessions), 0)::int AS sessions
  FROM practice_daily_time
 WHERE local_date <= $1::date`;

// Active day = an outcome attempt or active time that day.
const ACTIVE_DAYS_SQL = `
SELECT day - $1::date AS day_offset
  FROM (
         SELECT local_date AS day FROM practice_attempts
          WHERE word_outcome IS NOT NULL AND local_date <= $1::date
         UNION
         SELECT local_date FROM practice_daily_time
          WHERE active_ms > 0 AND local_date <= $1::date
       ) active_days
 ORDER BY day DESC`;

const BY_KIND_SQL = `
SELECT kind, sum(active_ms)::float8 AS active_ms, sum(sessions)::int AS sessions
  FROM practice_daily_time
 WHERE local_date > $1::date - $2::int AND local_date <= $1::date
 GROUP BY kind
HAVING sum(active_ms) > 0 OR sum(sessions) > 0
 ORDER BY sum(active_ms) DESC, kind`;

const COUNTS_SQL = `
SELECT count(*) FILTER (WHERE in_error_book)::int AS errors,
       (SELECT count(*)::int FROM listening_sentences WHERE in_error_book) AS sentence_errors,
       count(*) FILTER (WHERE is_favorite)::int AS favorites,
       count(*) FILTER (WHERE is_mastered)::int AS mastered,
       count(*) FILTER (WHERE NOT is_mastered AND streak >= 2)::int AS familiar,
       count(*) FILTER (WHERE in_review)::int AS in_review,
       count(*) FILTER (WHERE in_review AND review_due_date <= $1::date)::int AS due_now
  FROM learner_words`;

/** Statistics of the `days`-day window ending at `localDate`, plus totals and counters. */
export async function loadStatsOverview(localDate: string, days: number): Promise<StatsOverview> {
  const pool = getPool();
  const [daily, totals, activeDays, byKind, counts] = await Promise.all([
    pool.query<DailyStatRow>(DAILY_SQL, [localDate, days]),
    pool.query<TotalsRow>(TOTALS_SQL, [localDate]),
    pool.query<{ day_offset: number }>(ACTIVE_DAYS_SQL, [localDate]),
    pool.query<KindRow>(BY_KIND_SQL, [localDate, days]),
    pool.query<CountsRow>(COUNTS_SQL, [localDate]),
  ]);
  return buildStatsOverview(localDate, {
    daily: daily.rows,
    totals: totals.rows[0],
    activeDayOffsets: activeDays.rows.map((row) => Number(row.day_offset)),
    byKind: byKind.rows,
    counts: counts.rows[0],
  });
}
