import type { PoolClient } from 'pg';
import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import type {
  WordBookChapterInput,
  WordBookInput,
  WordBookSaveResult,
} from '../../../src/models/practice';
import { withTransaction } from '../../database';
import { HttpError } from '../../http-helpers';
import { layoutBlocks, layoutMerged, type ChapterLayout } from './book-layout';
import { clearChapters, lockBook, requireCustomBook, type LockedBook } from './book-rows';
import { loadBookDetail } from './book-summaries';
import { parseWordList, type ParsedWordList } from './word-list-parser';

const SAMPLE_LIMIT = 50;

const INSERT_BOOK_SQL = `
INSERT INTO word_books (kind, title, description, words_per_chapter, word_order, word_count, source, in_library)
VALUES ('custom', $1::text, $2::text, $3::int, 'original', $4::int, $5::jsonb, TRUE)
RETURNING id::int AS id`;

const REPLACE_BOOK_SQL = `
UPDATE word_books
   SET title = $2::text, description = $3::text, words_per_chapter = $4::int,
       word_order = 'original', word_count = $5::int, source = $6::jsonb, updated_at = now()
 WHERE id = $1::bigint`;

const INSERT_CHAPTERS_SQL = `
INSERT INTO word_book_chapters (book_id, position, title, word_count)
SELECT $1::bigint, u.position, u.title, u.word_count
  FROM unnest($2::int[], $3::text[], $4::int[]) AS u(position, title, word_count)`;

const INSERT_ITEMS_SQL = `
INSERT INTO word_book_items (book_id, chapter_id, position, word_key, headword, entry_id, custom_definition)
SELECT $1::bigint, c.id, u.position, u.word_key, u.headword, u.entry_id, u.meaning
  FROM unnest($2::int[], $3::int[], $4::text[], $5::text[], $6::bigint[], $7::text[])
       AS u(chapter_position, position, word_key, headword, entry_id, meaning)
  JOIN word_book_chapters c ON c.book_id = $1::bigint AND c.position = u.chapter_position`;

/** The blocks stored in `word_books.source` (`{ chapters: [{ title?, text }] }`). */
export function storedBlocks(source: unknown): WordBookChapterInput[] {
  const chapters = (source as { chapters?: unknown } | null)?.chapters;
  if (!Array.isArray(chapters)) return [];
  return chapters.flatMap((block: { title?: unknown; text?: unknown } | null) => {
    if (typeof block?.text !== 'string') return [];
    const title = typeof block.title === 'string' && block.title ? { title: block.title } : {};
    return [{ ...title, text: block.text }];
  });
}

/** 400 `no_words` / `too_many_words` unless the list holds 1 to 5000 distinct words. */
function parseSubmission(blocks: readonly WordBookChapterInput[]): ParsedWordList {
  const list = parseWordList(blocks);
  if (list.entryCount === 0) throw new HttpError(400, 'no_words', '词表里没有可识别的单词');
  if (list.entryCount > PRACTICE_LIMITS.bookEntries) {
    throw new HttpError(
      400,
      'too_many_words',
      `一本词书最多收录 ${PRACTICE_LIMITS.bookEntries} 个单词`,
    );
  }
  return list;
}

/** Dictionary entry ids by exact `normalized_headword` (= word key). */
async function matchEntries(
  client: PoolClient,
  list: ParsedWordList,
): Promise<Map<string, number>> {
  const keys = list.blocks.flatMap((block) => block.entries.map((entry) => entry.wordKey));
  const { rows } = await client.query<{ id: number; normalized_headword: string }>(
    `SELECT id::int AS id, normalized_headword
       FROM dictionary_entries
      WHERE normalized_headword = ANY($1::text[])`,
    [keys],
  );
  return new Map(rows.map((row) => [row.normalized_headword, row.id]));
}

/** Chapters and items of a custom book, each with one `unnest` insert. */
async function insertChapters(
  client: PoolClient,
  bookId: number,
  chapters: readonly ChapterLayout[],
  entryIds: ReadonlyMap<string, number>,
): Promise<void> {
  await client.query(INSERT_CHAPTERS_SQL, [
    bookId,
    chapters.map((chapter) => chapter.position),
    chapters.map((chapter) => chapter.title ?? null),
    chapters.map((chapter) => chapter.entries.length),
  ]);
  const items = chapters.flatMap((chapter) =>
    chapter.entries.map((entry, index) => ({
      chapter: chapter.position,
      position: index + 1,
      entry,
    })),
  );
  await client.query(INSERT_ITEMS_SQL, [
    bookId,
    items.map((item) => item.chapter),
    items.map((item) => item.position),
    items.map((item) => item.entry.wordKey),
    items.map((item) => item.entry.headword),
    items.map((item) => entryIds.get(item.entry.wordKey) ?? null),
    items.map((item) => item.entry.meaning ?? null),
  ]);
}

function unmatchedSamples(list: ParsedWordList, entryIds: ReadonlyMap<string, number>): string[] {
  return list.blocks
    .flatMap((block) => block.entries)
    .filter((entry) => !entryIds.has(entry.wordKey))
    .slice(0, SAMPLE_LIMIT)
    .map((entry) => entry.headword);
}

async function storeBookRow(
  client: PoolClient,
  input: WordBookInput,
  wordCount: number,
  bookId: number | undefined,
): Promise<number> {
  const source = JSON.stringify({ chapters: input.chapters });
  const description = input.description ?? '';
  if (bookId === undefined) {
    const { rows } = await client.query<{ id: number }>(INSERT_BOOK_SQL, [
      input.title,
      description,
      input.wordsPerChapter,
      wordCount,
      source,
    ]);
    return rows[0]!.id;
  }
  requireCustomBook(await lockBook(client, bookId));
  await clearChapters(client, bookId);
  await client.query(REPLACE_BOOK_SQL, [
    bookId,
    input.title,
    description,
    input.wordsPerChapter,
    wordCount,
    source,
  ]);
  return bookId;
}

/**
 * Creates a custom book (`bookId` omitted) or replaces every chapter of an existing one (SPEC 6.2,
 * 6.3): the submitted blocks are stored unchanged in `source`, the words are matched to the
 * dictionary by exact headword, unmatched words keep the user's meaning.
 */
export async function saveCustomBook(
  input: WordBookInput,
  bookId?: number,
): Promise<WordBookSaveResult> {
  const list = parseSubmission(input.chapters);
  const saved = await withTransaction(async (client) => {
    const id = await storeBookRow(client, input, list.entryCount, bookId);
    const entryIds = await matchEntries(client, list);
    await insertChapters(client, id, layoutBlocks(list.blocks, input.wordsPerChapter), entryIds);
    return { id, entryIds };
  });
  return {
    book: await loadBookDetail(saved.id),
    duplicates: list.duplicates,
    invalidLines: list.invalidLines,
    unmatched: unmatchedSamples(list, saved.entryIds),
  };
}

/**
 * Re-chapters a locked custom book from its stored source (SPEC 6.3): `original` keeps blocks and
 * titles, `alphabet` / `shuffle` merge all words into untitled chapters.
 */
export async function rechapterCustomBook(
  client: PoolClient,
  book: LockedBook,
  wordsPerChapter: number,
  order: 'original' | 'alphabet' | 'shuffle',
): Promise<void> {
  const list = parseSubmission(storedBlocks(book.source));
  const chapters =
    order === 'original'
      ? layoutBlocks(list.blocks, wordsPerChapter)
      : layoutMerged(list.blocks, wordsPerChapter, order, `book:${book.id}`);
  const entryIds = await matchEntries(client, list);
  await clearChapters(client, book.id);
  await insertChapters(client, book.id, chapters, entryIds);
  await client.query(
    `UPDATE word_books
        SET words_per_chapter = $2::int, word_order = $3::text, word_count = $4::int,
            updated_at = now()
      WHERE id = $1::bigint`,
    [book.id, wordsPerChapter, order, list.entryCount],
  );
}
