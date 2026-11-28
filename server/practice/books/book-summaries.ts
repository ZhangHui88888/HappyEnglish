import { BUILTIN_BOOK_TAGS } from '../../../src/constants/practice';
import type {
  WordBookChapter,
  WordBookDetail,
  WordBookKind,
  WordBookSummary,
  WordOrder,
} from '../../../src/models/practice';
import { getPool } from '../../database';
import {
  loadChapterSessionSummaries,
  loadCompletedChapterCounts,
  type ChapterSessionSummary,
} from '../sessions/session-queries';
import { bookNotFound } from './book-rows';

interface BookRow {
  id: number;
  kind: WordBookKind;
  builtin_key: string | null;
  title: string;
  description: string;
  exam_tag: string | null;
  skip_tags: string[];
  skipped_count: number;
  words_per_chapter: number;
  word_order: WordOrder;
  word_count: number;
  in_library: boolean;
  last_studied_at: Date | string | null;
  last_chapter_id: number | null;
  chapter_count: number;
}

interface Progress {
  learned: number;
  mastered: number;
}

interface ProgressRow extends Progress {
  book_id: number;
}

interface ChapterRow extends Progress {
  id: number;
  position: number;
  title: string | null;
  word_count: number;
}

const NO_PROGRESS: Progress = { learned: 0, mastered: 0 };

const BOOK_SELECT_SQL = `
SELECT b.id::int AS id, b.kind, b.builtin_key, b.title, b.description, b.exam_tag, b.skip_tags,
       b.skipped_count, b.words_per_chapter, b.word_order, b.word_count, b.in_library,
       b.last_studied_at, b.last_chapter_id::int AS last_chapter_id,
       (SELECT count(*)::int FROM word_book_chapters c WHERE c.book_id = b.id) AS chapter_count
  FROM word_books b`;

/** Learned (`first_seen_at` set) and mastered words per book; $1 = one book id or NULL for all. */
const BOOK_PROGRESS_SQL = `
SELECT i.book_id::int AS book_id,
       count(*) FILTER (WHERE lw.first_seen_at IS NOT NULL)::int AS learned,
       count(*) FILTER (WHERE lw.is_mastered)::int AS mastered
  FROM learner_words lw
  JOIN word_book_items i ON i.word_key = lw.word_key
 WHERE (lw.first_seen_at IS NOT NULL OR lw.is_mastered)
   AND ($1::bigint IS NULL OR i.book_id = $1::bigint)
 GROUP BY i.book_id`;

const CHAPTER_PROGRESS_SQL = `
SELECT c.id::int AS id, c.position, c.title, c.word_count,
       COALESCE(p.learned, 0)::int AS learned, COALESCE(p.mastered, 0)::int AS mastered
  FROM word_book_chapters c
  LEFT JOIN (
    SELECT i.chapter_id,
           count(*) FILTER (WHERE lw.first_seen_at IS NOT NULL) AS learned,
           count(*) FILTER (WHERE lw.is_mastered) AS mastered
      FROM word_book_items i
      JOIN learner_words lw ON lw.word_key = i.word_key
     WHERE i.book_id = $1::bigint
       AND (lw.first_seen_at IS NOT NULL OR lw.is_mastered)
     GROUP BY i.chapter_id
  ) p ON p.chapter_id = c.id
 WHERE c.book_id = $1::bigint
 ORDER BY c.position`;

function toSummary(row: BookRow, progress: Progress, completedChapters: number): WordBookSummary {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    ...(row.builtin_key ? { builtinKey: row.builtin_key } : {}),
    description: row.description,
    ...(row.exam_tag ? { examTag: row.exam_tag } : {}),
    skipTags: row.skip_tags,
    skippedWords: row.skipped_count,
    wordsPerChapter: row.words_per_chapter,
    wordOrder: row.word_order,
    wordCount: row.word_count,
    chapterCount: row.chapter_count,
    inLibrary: row.in_library,
    ...(row.last_studied_at ? { lastStudiedAt: new Date(row.last_studied_at).toISOString() } : {}),
    ...(row.last_chapter_id !== null ? { lastChapterId: row.last_chapter_id } : {}),
    progress: {
      learnedWords: progress.learned,
      masteredWords: progress.mastered,
      completedChapters,
    },
  };
}

type SessionFields = Pick<
  WordBookChapter,
  | 'lastAccuracy'
  | 'lastSessionAt'
  | 'unfinishedSessionId'
  | 'unfinishedMode'
  | 'unfinishedCompleted'
  | 'unfinishedTotal'
  | 'completed'
>;

/** The session-derived fields of a chapter, only those that are set. */
function sessionFields(summary: ChapterSessionSummary | undefined): SessionFields {
  if (!summary) return {};
  const { lastAccuracy, lastSessionAt, unfinishedSessionId, unfinishedMode } = summary;
  const { unfinishedCompleted, unfinishedTotal, completed } = summary;
  return {
    ...(lastAccuracy !== undefined ? { lastAccuracy } : {}),
    ...(lastSessionAt !== undefined ? { lastSessionAt } : {}),
    ...(unfinishedSessionId !== undefined ? { unfinishedSessionId } : {}),
    ...(unfinishedMode !== undefined ? { unfinishedMode } : {}),
    ...(unfinishedCompleted !== undefined ? { unfinishedCompleted } : {}),
    ...(unfinishedTotal !== undefined ? { unfinishedTotal } : {}),
    ...(completed ? { completed: true as const } : {}),
  };
}

function toChapter(row: ChapterRow, summary: ChapterSessionSummary | undefined): WordBookChapter {
  return {
    id: row.id,
    position: row.position,
    ...(row.title ? { title: row.title } : {}),
    wordCount: row.word_count,
    learnedWords: row.learned,
    masteredWords: row.mastered,
    ...sessionFields(summary),
  };
}

/** Every book: built-ins in the order of BUILTIN_BOOK_TAGS, then custom books newest first. */
export async function listBookSummaries(): Promise<WordBookSummary[]> {
  const [books, progress, completed] = await Promise.all([
    getPool().query<BookRow>(
      `${BOOK_SELECT_SQL}
        ORDER BY b.kind = 'custom', array_position($1::text[], b.builtin_key),
                 b.created_at DESC, b.id DESC`,
      [[...BUILTIN_BOOK_TAGS]],
    ),
    getPool().query<ProgressRow>(BOOK_PROGRESS_SQL, [null]),
    loadCompletedChapterCounts(),
  ]);
  const byBook = new Map(progress.rows.map((row) => [row.book_id, row]));
  return books.rows.map((row) =>
    toSummary(row, byBook.get(row.id) ?? NO_PROGRESS, completed.get(row.id) ?? 0),
  );
}

/** One book without its chapters; 404 `book_not_found`. */
export async function loadBookSummary(bookId: number): Promise<WordBookSummary> {
  const [books, progress, completed] = await Promise.all([
    getPool().query<BookRow>(`${BOOK_SELECT_SQL} WHERE b.id = $1::bigint`, [bookId]),
    getPool().query<ProgressRow>(BOOK_PROGRESS_SQL, [bookId]),
    loadCompletedChapterCounts(),
  ]);
  const row = books.rows[0];
  if (!row) throw bookNotFound();
  return toSummary(row, progress.rows[0] ?? NO_PROGRESS, completed.get(bookId) ?? 0);
}

/** One book with its chapters, their progress and their latest sessions; 404 `book_not_found`. */
export async function loadBookDetail(bookId: number): Promise<WordBookDetail> {
  const [books, chapters, sessions, completed] = await Promise.all([
    getPool().query<BookRow>(`${BOOK_SELECT_SQL} WHERE b.id = $1::bigint`, [bookId]),
    getPool().query<ChapterRow>(CHAPTER_PROGRESS_SQL, [bookId]),
    loadChapterSessionSummaries(bookId),
    loadCompletedChapterCounts(),
  ]);
  const row = books.rows[0];
  if (!row) throw bookNotFound();
  // Words are unique inside a book, so the book's progress is the sum over its chapters.
  const totals = chapters.rows.reduce<Progress>(
    (sum, chapter) => ({
      learned: sum.learned + chapter.learned,
      mastered: sum.mastered + chapter.mastered,
    }),
    NO_PROGRESS,
  );
  return {
    ...toSummary(row, totals, completed.get(bookId) ?? 0),
    chapters: chapters.rows.map((chapter) => toChapter(chapter, sessions.get(chapter.id))),
  };
}
