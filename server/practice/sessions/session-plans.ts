import type { PracticeWordSource, WordSessionKind } from '../../../src/models/practice';
import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import { getPool } from '../../database';
import { HttpError } from '../../http-helpers';
import { loadChapterWordSources, loadWordSourcesByKeys } from '../books/word-payload';
import { findErrorWordKeys } from '../learner/error-words';
import { invalid, type StartSessionRequest } from './session-input';

/** What a new word session will contain, before the words are built. */
export interface SessionPlan {
  sources: PracticeWordSource[];
  /** Stored data title: the book's title for chapter sessions, '' otherwise. */
  title: string;
  book?: { id: number };
  chapter?: { id: number; position: number };
  skippedMastered: number;
  subset: boolean;
}

/** Newest mistakes / saved words taken when the request names no words. */
const DEFAULT_LIST_SIZE = 200;

const CHAPTER_SQL = `SELECT c.id::int AS id, c.position, b.id::int AS book_id, b.title AS book_title
  FROM word_book_chapters c
  JOIN word_books b ON b.id = c.book_id
 WHERE c.id = $1`;

const MASTERED_KEYS_SQL = `SELECT word_key FROM learner_words
 WHERE word_key = ANY($1::text[]) AND is_mastered`;

/** A learner_words row due for review on the date bound to `dateParam` (SPEC 6.8). */
export const dueOn = (dateParam: string): string =>
  `in_review AND review_due_date <= ${dateParam}::date`;

// Reviewed today = distinct words with an outcome attempt dated that day in review sessions.
const REVIEW_COUNTS_SQL = `SELECT
  (SELECT count(DISTINCT a.word_key)::int
     FROM practice_attempts a
     JOIN practice_sessions s ON s.id = a.session_id
    WHERE s.kind = 'review' AND a.local_date = $1::date AND a.word_outcome IS NOT NULL
  ) AS reviewed_today,
  (SELECT count(*)::int FROM learner_words
    WHERE ${dueOn('$1')}
  ) AS due_now`;

const DUE_KEYS_SQL = `SELECT word_key FROM learner_words
 WHERE ${dueOn('$1')}
 ORDER BY review_due_date, review_due_at, word_key
 LIMIT $2`;

const FAVORITE_KEYS_SQL = `SELECT word_key FROM learner_words
 WHERE is_favorite
 ORDER BY favorited_at DESC, word_key
 LIMIT $1`;

interface ChapterRow {
  id: number;
  position: number;
  book_id: number;
  book_title: string;
}

function conflict(code: string, message: string): HttpError {
  return new HttpError(409, code, message);
}

export function noWordsAvailable(): HttpError {
  return conflict('no_words_available', '没有可以练习的单词');
}

async function wordKeysOf(sql: string, params: unknown[]): Promise<string[]> {
  const { rows } = await getPool().query<{ word_key: string }>(sql, params);
  return rows.map((row) => row.word_key);
}

async function loadChapter(request: StartSessionRequest): Promise<ChapterRow> {
  if (request.chapterId === undefined) throw invalid('章节练习需要 chapterId');
  const { rows } = await getPool().query<ChapterRow>(CHAPTER_SQL, [request.chapterId]);
  const chapter = rows[0];
  if (!chapter || (request.bookId !== undefined && chapter.book_id !== request.bookId)) {
    throw new HttpError(404, 'chapter_not_found', '章节不存在');
  }
  return chapter;
}

/** The chapter's words in the order of `wordKeys` (a subset run); keys outside the chapter drop out. */
function pickInOrder(sources: PracticeWordSource[], wordKeys: string[]): PracticeWordSource[] {
  const byKey = new Map(sources.map((source) => [source.wordKey, source]));
  return wordKeys.flatMap((key) => byKey.get(key) ?? []);
}

async function planChapter(request: StartSessionRequest): Promise<SessionPlan> {
  const chapter = await loadChapter(request);
  const all = await loadChapterWordSources(chapter.id);
  const picked = request.wordKeys ? pickInOrder(all, request.wordKeys) : all;
  if (picked.length === 0) throw noWordsAvailable();
  const mastered = new Set(
    request.includeMastered
      ? []
      : await wordKeysOf(MASTERED_KEYS_SQL, [picked.map((source) => source.wordKey)]),
  );
  const sources = picked.filter((source) => !mastered.has(source.wordKey));
  if (sources.length === 0) throw conflict('all_mastered', '本章单词都已掌握');
  return {
    sources,
    title: chapter.book_title,
    book: { id: chapter.book_id },
    chapter: { id: chapter.id, position: chapter.position },
    skippedMastered: picked.length - sources.length,
    subset: request.wordKeys !== undefined,
  };
}

async function planFromKeys(wordKeys: string[]): Promise<SessionPlan> {
  if (wordKeys.length === 0) throw noWordsAvailable();
  const sources = await loadWordSourcesByKeys(wordKeys);
  return { sources, title: '', skippedMastered: 0, subset: false };
}

/** The most overdue words, at most min(limit, dailyLimit − reviewed today) (SPEC 6.8). */
async function planReview(request: StartSessionRequest): Promise<SessionPlan> {
  const { rows } = await getPool().query<{ reviewed_today: number; due_now: number }>(
    REVIEW_COUNTS_SQL,
    [request.localDate],
  );
  const counts = rows[0] ?? { reviewed_today: 0, due_now: 0 };
  if (counts.due_now === 0) throw noWordsAvailable();
  const take = Math.min(request.limit, request.dailyLimit - counts.reviewed_today);
  if (take <= 0) throw conflict('review_limit_reached', '今天的复习已达上限');
  return planFromKeys(await wordKeysOf(DUE_KEYS_SQL, [request.localDate, take]));
}

async function planErrors(request: StartSessionRequest): Promise<SessionPlan> {
  if (request.wordKeys) return planFromKeys(request.wordKeys);
  const limit = request.errorFilter ? PRACTICE_LIMITS.selectionWordKeys : DEFAULT_LIST_SIZE;
  return planFromKeys(await findErrorWordKeys(request.errorFilter ?? {}, limit));
}

async function planFavorites(request: StartSessionRequest): Promise<SessionPlan> {
  if (request.wordKeys) return planFromKeys(request.wordKeys);
  return planFromKeys(await wordKeysOf(FAVORITE_KEYS_SQL, [DEFAULT_LIST_SIZE]));
}

const PLANNERS: Readonly<
  Record<WordSessionKind, (request: StartSessionRequest) => Promise<SessionPlan>>
> = {
  chapter: planChapter,
  review: planReview,
  errors: planErrors,
  favorites: planFavorites,
};

/** Picks the words of a new session from its kind's source (SPEC 6.6, 6.8). */
export function planSession(request: StartSessionRequest): Promise<SessionPlan> {
  return PLANNERS[request.kind](request);
}
