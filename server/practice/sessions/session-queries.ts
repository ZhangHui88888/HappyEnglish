import type { PoolClient } from 'pg';
import type { WordSessionKind, WordSessionMode } from '../../../src/models/practice';
import { getPool } from '../../database';
import { toIsoString, type Queryable } from './session-record';

export interface ChapterSessionSummary {
  lastAccuracy?: number;
  lastSessionAt?: string;
  unfinishedSessionId?: number;
  unfinishedMode?: WordSessionMode;
  unfinishedCompleted?: number;
  unfinishedTotal?: number;
  completed: boolean;
}

/** The unfinished sessions a new word session replaces (see `endReplacedSessions`). */
export type ReplacedSessions =
  | { kind: 'chapter'; chapterId: number; regular: boolean }
  | { kind: Exclude<WordSessionKind, 'chapter'> };

/** `REGULAR_CHAPTER_SESSION` for the practice_sessions row `alias`. */
const regularChapterSession = (alias: string): string =>
  `${alias}.kind = 'chapter' AND ${alias}.mode <> 'walkman'
   AND NOT (${alias}.meta @> '{"subset": true}') AND NOT (${alias}.meta @> '{"studyMode": true}')`;

/**
 * Sessions that speak for a chapter (SPEC 6.8): kind chapter, not walkman, not a subset run
 * ("practise the wrong words again") and not studied with the word shown.
 */
export const REGULAR_CHAPTER_SESSION = regularChapterSession('s');

/** Unfinished = neither completed nor ended (SPEC 6.6). */
const UNFINISHED = 'NOT s.is_completed AND s.ended_at IS NULL';

/** A session that can give an accuracy: completed, with at least one word outcome. */
const SCORED = 's.is_completed AND s.correct_items + s.wrong_items > 0';

/** `expression` of the newest session (by start) among the group's sessions matching `condition`. */
const newest = (expression: string, condition: string): string =>
  `(array_agg(${expression} ORDER BY s.started_at DESC, s.id DESC) FILTER (WHERE ${condition}))[1]`;

const CHAPTER_SUMMARIES_SQL = `SELECT s.chapter_id::int AS chapter_id,
       max(s.started_at) AS last_session_at,
       bool_or(s.is_completed) AS completed,
       ${newest('s.correct_items', SCORED)} AS scored_correct,
       ${newest('s.wrong_items', SCORED)} AS scored_wrong,
       ${newest('s.id::int', UNFINISHED)} AS unfinished_id,
       ${newest('s.mode', UNFINISHED)} AS unfinished_mode,
       ${newest('s.completed_items', UNFINISHED)} AS unfinished_completed,
       ${newest('s.total_items', UNFINISHED)} AS unfinished_total
  FROM word_book_chapters c
  JOIN practice_sessions s ON s.chapter_id = c.id
 WHERE c.book_id = $1 AND ${REGULAR_CHAPTER_SESSION}
 GROUP BY s.chapter_id`;

const COMPLETED_CHAPTER_COUNTS_SQL = `SELECT c.book_id::int AS book_id,
       count(DISTINCT c.id)::int AS chapters
  FROM word_book_chapters c
  JOIN practice_sessions s ON s.chapter_id = c.id
 WHERE s.is_completed AND ${REGULAR_CHAPTER_SESSION}
 GROUP BY c.book_id`;

interface ChapterSummaryRow {
  chapter_id: number;
  last_session_at: Date | string;
  completed: boolean;
  scored_correct: number | null;
  scored_wrong: number | null;
  unfinished_id: number | null;
  unfinished_mode: string | null;
  unfinished_completed: number | null;
  unfinished_total: number | null;
}

function accuracyOf(row: ChapterSummaryRow): Pick<ChapterSessionSummary, 'lastAccuracy'> {
  if (row.scored_correct === null || row.scored_wrong === null) return {};
  return { lastAccuracy: row.scored_correct / (row.scored_correct + row.scored_wrong) };
}

function unfinishedOf(
  row: ChapterSummaryRow,
): Pick<
  ChapterSessionSummary,
  'unfinishedSessionId' | 'unfinishedMode' | 'unfinishedCompleted' | 'unfinishedTotal'
> {
  if (row.unfinished_id === null) return {};
  return {
    unfinishedSessionId: row.unfinished_id,
    unfinishedMode: row.unfinished_mode as WordSessionMode,
    unfinishedCompleted: row.unfinished_completed ?? 0,
    unfinishedTotal: row.unfinished_total ?? 0,
  };
}

/**
 * Per chapter of a book (keyed by chapter id; chapters without a regular session are absent):
 * the accuracy of the newest completed regular session that has outcomes, the start of the
 * newest regular session, the newest unfinished regular session, and whether any regular
 * session of the chapter was completed.
 */
export async function loadChapterSessionSummaries(
  bookId: number,
): Promise<Map<number, ChapterSessionSummary>> {
  const { rows } = await getPool().query<ChapterSummaryRow>(CHAPTER_SUMMARIES_SQL, [bookId]);
  return new Map(
    rows.map((row) => [
      row.chapter_id,
      {
        completed: row.completed,
        lastSessionAt: toIsoString(row.last_session_at),
        ...accuracyOf(row),
        ...unfinishedOf(row),
      },
    ]),
  );
}

/** Book id → number of its chapters with a completed regular session (books without one are absent). */
export async function loadCompletedChapterCounts(): Promise<Map<number, number>> {
  const { rows } = await getPool().query<{ book_id: number; chapters: number }>(
    COMPLETED_CHAPTER_COUNTS_SQL,
  );
  return new Map(rows.map((row) => [row.book_id, row.chapters]));
}

/** Ends every unfinished chapter session of a book (before it is re-chaptered, replaced or deleted). */
export async function endUnfinishedChapterSessions(
  bookId: number,
  client: PoolClient,
): Promise<void> {
  await client.query(
    `UPDATE practice_sessions s SET ended_at = now()
      WHERE s.kind = 'chapter' AND s.book_id = $1 AND ${UNFINISHED}`,
    [bookId],
  );
}

// The chapter's unfinished sessions of one class: regular, or walkman / subset / study mode.
const END_CHAPTER_CLASS_SQL = `UPDATE practice_sessions s SET ended_at = now()
 WHERE s.kind = 'chapter' AND s.chapter_id = $1 AND ${UNFINISHED}
   AND (${REGULAR_CHAPTER_SESSION}) = $2::boolean`;

const END_KIND_SQL = `UPDATE practice_sessions s SET ended_at = now()
 WHERE s.kind = $1 AND ${UNFINISHED}`;

/**
 * Ends the unfinished sessions a new word session replaces, inside its start transaction and
 * before its row is inserted (SPEC 6.6): a chapter session ends the older sessions of that
 * chapter of its own class only, so walkman, subset and study-mode runs never cost the chapter
 * its unfinished regular session (and the other way round); a review, errors or favorites
 * session ends the older unfinished sessions of its kind, so a stale one is not offered again.
 */
export async function endReplacedSessions(
  replaced: ReplacedSessions,
  client: Queryable,
): Promise<void> {
  if (replaced.kind === 'chapter') {
    await client.query(END_CHAPTER_CLASS_SQL, [replaced.chapterId, replaced.regular]);
    return;
  }
  await client.query(END_KIND_SQL, [replaced.kind]);
}

// The regular sessions the start of s ended: that start ended them and inserted s in one
// transaction, so their ended_at is exactly s.started_at (both are that transaction's now()).
const GIVE_BACK_REGULAR_SQL = `UPDATE practice_sessions o SET ended_at = NULL
  FROM practice_sessions s
 WHERE s.id = $1 AND s.kind = 'chapter' AND s.ended_at IS NULL AND NOT s.is_completed
   AND NOT EXISTS (SELECT 1 FROM practice_attempts a WHERE a.session_id = s.id)
   AND o.chapter_id = s.chapter_id AND o.id <> s.id AND o.ended_at = s.started_at
   AND NOT o.is_completed AND ${regularChapterSession('o')}`;

const END_OLDER_NON_REGULAR_SQL = `UPDATE practice_sessions o SET ended_at = now()
  FROM practice_sessions s
 WHERE s.id = $1 AND s.kind = 'chapter' AND o.kind = 'chapter' AND o.chapter_id = s.chapter_id
   AND o.started_at < s.started_at AND NOT o.is_completed AND o.ended_at IS NULL
   AND NOT (${regularChapterSession('o')})`;

/**
 * A chapter session turns into a study-mode session (its first PATCH with `meta.studyMode =
 * true`; the start request cannot say so): it moves to the walkman / subset / study class. Run
 * before that PATCH is applied. While nothing was answered in it and it is still open, it gives
 * back the regular sessions its own start ended; the older unfinished sessions of its new class
 * end, as `endReplacedSessions` would have done.
 */
export async function reclassifyAsStudySession(
  sessionId: number,
  client: Queryable,
): Promise<void> {
  await client.query(GIVE_BACK_REGULAR_SQL, [sessionId]);
  await client.query(END_OLDER_NON_REGULAR_SQL, [sessionId]);
}
