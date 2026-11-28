import type { PoolClient } from 'pg';
import type {
  PracticeWord,
  RechapterInput,
  WordBookDetail,
  WordBookInput,
  WordBookKind,
  WordBookRef,
  WordBookSummary,
  WordChapterRef,
} from '../../../src/models/practice';
import { getPool, withTransaction } from '../../database';
import { HttpError } from '../../http-helpers';
import { endUnfinishedChapterSessions } from '../sessions/session-queries';
import type { BookPatch } from './book-input';
import {
  bookNotFound,
  clearChapters,
  lockBook,
  requireCustomBook,
  type LockedBook,
} from './book-rows';
import { loadBookDetail, loadBookSummary } from './book-summaries';
import { fillBuiltinBook } from './builtin-books';
import { rechapterCustomBook, storedBlocks } from './custom-books';
import { buildPracticeWords, loadChapterWordSources } from './word-payload';

interface ChapterRefRow {
  book_id: number;
  kind: WordBookKind;
  book_title: string;
  builtin_key: string | null;
  chapter_id: number | null;
  position: number | null;
  chapter_title: string | null;
}

function invalid(message: string): HttpError {
  return new HttpError(400, 'validation_failed', message);
}

/** Title / description: custom books only (409 `builtin_readonly`); `inLibrary` for every book. */
export async function patchBook(bookId: number, patch: BookPatch): Promise<WordBookSummary> {
  const { rows } = await getPool().query<{ kind: WordBookKind }>(
    'SELECT kind FROM word_books WHERE id = $1::bigint',
    [bookId],
  );
  const book = rows[0];
  if (!book) throw bookNotFound();
  if (patch.title !== undefined || patch.description !== undefined) requireCustomBook(book);
  if (Object.keys(patch).length > 0) {
    await getPool().query(
      `UPDATE word_books
          SET title = COALESCE($2::text, title),
              description = COALESCE($3::text, description),
              in_library = COALESCE($4::boolean, in_library),
              updated_at = now()
        WHERE id = $1::bigint`,
      [bookId, patch.title ?? null, patch.description ?? null, patch.inLibrary ?? null],
    );
  }
  return await loadBookSummary(bookId);
}

/** Custom books only; the book's unfinished chapter sessions are ended first (SPEC 6.3). */
export async function deleteBook(bookId: number): Promise<void> {
  await withTransaction(async (client) => {
    requireCustomBook(await lockBook(client, bookId));
    await endUnfinishedChapterSessions(bookId, client);
    await client.query('DELETE FROM word_books WHERE id = $1::bigint', [bookId]);
  });
}

async function rechapterBuiltin(
  client: PoolClient,
  book: LockedBook,
  input: RechapterInput,
): Promise<void> {
  const tag = book.builtinKey ?? '';
  if (input.wordOrder === 'original') throw invalid('内置词书没有“原顺序”');
  const skipTags = input.skipTags ?? book.skipTags;
  if (skipTags.includes(tag)) throw invalid('不能跳过词书自身的考试标签');
  await clearChapters(client, book.id);
  const layout = { wordsPerChapter: input.wordsPerChapter, wordOrder: input.wordOrder, skipTags };
  const wordCount = await fillBuiltinBook(client, book.id, tag, layout);
  if (wordCount === 0) throw new HttpError(400, 'no_words', '跳过这些标签后词书里没有单词');
}

async function rechapterCustom(
  client: PoolClient,
  book: LockedBook,
  input: RechapterInput,
): Promise<void> {
  if (input.wordOrder === 'frequency') throw invalid('自定义词书不能按词频排序');
  if (input.skipTags !== undefined) throw invalid('skipTags 只适用于内置词书');
  await rechapterCustomBook(client, book, input.wordsPerChapter, input.wordOrder);
}

/** Rebuilds the chapters in one transaction (SPEC 6.3); learner records are per word and stay. */
export async function rechapterBook(
  bookId: number,
  input: RechapterInput,
): Promise<WordBookDetail> {
  await withTransaction(async (client) => {
    const book = await lockBook(client, bookId);
    await (book.kind === 'builtin'
      ? rechapterBuiltin(client, book, input)
      : rechapterCustom(client, book, input));
  });
  return await loadBookDetail(bookId);
}

/** The stored submission of a custom book, ready to be edited and sent back with PUT. */
export async function loadBookSource(bookId: number): Promise<WordBookInput> {
  const { rows } = await getPool().query<{
    kind: WordBookKind;
    title: string;
    description: string;
    words_per_chapter: number;
    source: unknown;
  }>(
    `SELECT kind, title, description, words_per_chapter, source
       FROM word_books
      WHERE id = $1::bigint`,
    [bookId],
  );
  const row = rows[0];
  if (!row) throw bookNotFound();
  requireCustomBook(row);
  return {
    title: row.title,
    ...(row.description ? { description: row.description } : {}),
    wordsPerChapter: row.words_per_chapter,
    chapters: storedBlocks(row.source),
  };
}

function toRefs(row: ChapterRefRow): { book: WordBookRef; chapter: WordChapterRef } | undefined {
  if (row.chapter_id === null || row.position === null) return undefined;
  return {
    book: {
      id: row.book_id,
      kind: row.kind,
      title: row.book_title,
      ...(row.builtin_key ? { builtinKey: row.builtin_key } : {}),
    },
    chapter: {
      id: row.chapter_id,
      position: row.position,
      ...(row.chapter_title ? { title: row.chapter_title } : {}),
    },
  };
}

/** One chapter's practice words; 404 `book_not_found` / `chapter_not_found` (chapter of another book). */
export async function loadChapterWords(
  bookId: number,
  chapterId: number,
  withOptions: boolean,
): Promise<{ book: WordBookRef; chapter: WordChapterRef; words: PracticeWord[] }> {
  const { rows } = await getPool().query<ChapterRefRow>(
    `SELECT b.id::int AS book_id, b.kind, b.title AS book_title, b.builtin_key,
            c.id::int AS chapter_id, c.position, c.title AS chapter_title
       FROM word_books b
       LEFT JOIN word_book_chapters c ON c.id = $2::bigint AND c.book_id = b.id
      WHERE b.id = $1::bigint`,
    [bookId, chapterId],
  );
  const row = rows[0];
  if (!row) throw bookNotFound();
  const refs = toRefs(row);
  if (!refs) throw new HttpError(404, 'chapter_not_found', '章节不存在或不属于这本词书');
  const words = await buildPracticeWords(await loadChapterWordSources(chapterId), {
    withOptions,
    optionPoolBookId: bookId,
    optionSeed: `chapter:${chapterId}`,
  });
  return { ...refs, words };
}
