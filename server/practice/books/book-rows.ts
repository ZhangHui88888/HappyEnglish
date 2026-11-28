import type { PoolClient } from 'pg';
import type { WordBookKind, WordOrder } from '../../../src/models/practice';
import { HttpError } from '../../http-helpers';
import { endUnfinishedChapterSessions } from '../sessions/session-queries';

/** A word book row locked for an update inside a transaction. */
export interface LockedBook {
  id: number;
  kind: WordBookKind;
  builtinKey: string | null;
  skipTags: string[];
  wordsPerChapter: number;
  wordOrder: WordOrder;
  wordCount: number;
  /** The book has been studied at least once (`last_studied_at` is set). */
  studied: boolean;
  source: unknown;
}

interface LockedBookRow {
  id: number;
  kind: WordBookKind;
  builtin_key: string | null;
  skip_tags: string[];
  words_per_chapter: number;
  word_order: WordOrder;
  word_count: number;
  studied: boolean;
  source: unknown;
}

export function bookNotFound(): HttpError {
  return new HttpError(404, 'book_not_found', '词书不存在');
}

/** `SELECT … FOR UPDATE` of one book; 404 `book_not_found` when it does not exist. */
export async function lockBook(client: PoolClient, bookId: number): Promise<LockedBook> {
  const { rows } = await client.query<LockedBookRow>(
    `SELECT id::int AS id, kind, builtin_key, skip_tags, words_per_chapter, word_order,
            word_count, last_studied_at IS NOT NULL AS studied, source
       FROM word_books
      WHERE id = $1::bigint
        FOR UPDATE`,
    [bookId],
  );
  const row = rows[0];
  if (!row) throw bookNotFound();
  return {
    id: row.id,
    kind: row.kind,
    builtinKey: row.builtin_key,
    skipTags: row.skip_tags,
    wordsPerChapter: row.words_per_chapter,
    wordOrder: row.word_order,
    wordCount: row.word_count,
    studied: row.studied,
    source: row.source,
  };
}

/** 409 `builtin_readonly` unless the book is a custom one. */
export function requireCustomBook(book: { kind: WordBookKind }): void {
  if (book.kind !== 'custom') {
    throw new HttpError(409, 'builtin_readonly', '内置词书不能修改、替换或删除');
  }
}

/**
 * First step of re-chaptering, replacing and deleting (SPEC 6.3): ends the book's unfinished chapter
 * sessions, then deletes its chapters (the items cascade; `last_chapter_id` and the sessions'
 * `chapter_id` become NULL). Learner records are per word and stay.
 */
export async function clearChapters(client: PoolClient, bookId: number): Promise<void> {
  await endUnfinishedChapterSessions(bookId, client);
  await client.query('DELETE FROM word_book_chapters WHERE book_id = $1::bigint', [bookId]);
}
