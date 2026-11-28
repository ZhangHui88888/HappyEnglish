import type { PoolClient } from 'pg';
import { BUILTIN_BOOK_TAGS } from '../../../src/constants/practice';
import type { WordOrder } from '../../../src/models/practice';
import { getPool, withTransaction } from '../../database';
import { clearChapters, lockBook } from './book-rows';
import { BUILTIN_HEADWORD_PATTERN, FILL_BUILTIN_SQL, MEMBER_COUNTS_SQL } from './builtin-sql';

/** Stored fallback titles; the UI names built-in books from `builtinKey`. */
const BUILTIN_TITLES: Readonly<Record<string, string>> = {
  ielts: 'IELTS',
  toefl: 'TOEFL',
  gre: 'GRE',
  cet6: 'CET-6',
  cet4: 'CET-4',
  ky: '考研',
  gk: '高考',
  zk: '中考',
};
/** Basic words skipped by default (SPEC 6.1). */
const DEFAULT_SKIP_TAGS: Readonly<Record<string, readonly string[]>> = {
  ielts: ['zk', 'gk'],
  toefl: ['zk', 'gk'],
  gre: ['zk', 'gk'],
  cet6: ['zk', 'gk'],
  ky: ['zk', 'gk'],
  cet4: ['zk'],
  gk: ['zk'],
  zk: [],
};
const DEFAULT_WORDS_PER_CHAPTER = 50;

const INSERT_BUILTIN_SQL = `
INSERT INTO word_books (kind, builtin_key, title, exam_tag, skip_tags, words_per_chapter, word_order)
VALUES ('builtin', $1::text, $2::text, $1::text, $3::text[], $4::int, 'frequency')
ON CONFLICT (builtin_key) DO NOTHING
RETURNING id::int AS id`;

const UPDATE_LAYOUT_SQL = `
UPDATE word_books
   SET words_per_chapter = $2::int, word_order = $3::text, skip_tags = $4::text[],
       word_count = $5::int, skipped_count = $6::int, updated_at = now()
 WHERE id = $1::bigint`;

/** How a built-in book is cut into chapters. */
export interface BuiltinLayout {
  wordsPerChapter: number;
  wordOrder: WordOrder;
  skipTags: readonly string[];
}

interface BuiltinRow {
  id: number;
  builtin_key: string;
  word_count: number;
  skip_tags: string[];
  studied: boolean;
}

function defaultLayout(tag: string): BuiltinLayout {
  return {
    wordsPerChapter: DEFAULT_WORDS_PER_CHAPTER,
    wordOrder: 'frequency',
    skipTags: DEFAULT_SKIP_TAGS[tag] ?? [],
  };
}

/**
 * Builds the chapters and items of a built-in book whose chapters were just cleared, and stores
 * the layout and the new counts on the book row. Returns the number of words of the book.
 */
export async function fillBuiltinBook(
  client: PoolClient,
  bookId: number,
  tag: string,
  layout: BuiltinLayout,
): Promise<number> {
  const skipTags = [...layout.skipTags];
  const { rows } = await client.query<{ word_count: number; skipped_count: number }>(
    FILL_BUILTIN_SQL,
    [tag, BUILTIN_HEADWORD_PATTERN, skipTags, bookId, layout.wordsPerChapter, layout.wordOrder],
  );
  const wordCount = rows[0]?.word_count ?? 0;
  await client.query(UPDATE_LAYOUT_SQL, [
    bookId,
    layout.wordsPerChapter,
    layout.wordOrder,
    skipTags,
    wordCount,
    rows[0]?.skipped_count ?? 0,
  ]);
  return wordCount;
}

async function createBuiltinBook(client: PoolClient, tag: string): Promise<void> {
  const layout = defaultLayout(tag);
  const { rows } = await client.query<{ id: number }>(INSERT_BUILTIN_SQL, [
    tag,
    BUILTIN_TITLES[tag] ?? tag,
    [...layout.skipTags],
    layout.wordsPerChapter,
  ]);
  const bookId = rows[0]?.id;
  // No row: another request created the book while this one waited for the lock.
  if (bookId !== undefined) await fillBuiltinBook(client, bookId, tag, layout);
}

/**
 * One transaction per book: the advisory lock serialises concurrent lists, then the book is
 * created (`ON CONFLICT DO NOTHING` is the re-check) or, when still never studied and still not
 * matching the current member count, rebuilt with its own layout.
 */
async function syncBuiltinBook(
  tag: string,
  bookId: number | undefined,
  expected: number,
): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('practice-builtin:' || $1::text))`, [
      tag,
    ]);
    if (bookId === undefined) return await createBuiltinBook(client, tag);
    const book = await lockBook(client, bookId);
    if (book.studied || book.wordCount === expected) return;
    await clearChapters(client, book.id);
    await fillBuiltinBook(client, book.id, tag, book);
  });
}

async function loadBuiltinRows(): Promise<Map<string, BuiltinRow>> {
  const { rows } = await getPool().query<BuiltinRow>(
    `SELECT id::int AS id, builtin_key, word_count, skip_tags, last_studied_at IS NOT NULL AS studied
       FROM word_books
      WHERE kind = 'builtin'`,
  );
  return new Map(rows.map((row) => [row.builtin_key, row]));
}

async function loadMemberCounts(
  books: ReadonlyArray<{ tag: string; skipTags: readonly string[] }>,
): Promise<Map<string, number>> {
  const { rows } = await getPool().query<{ tag: string; word_count: number }>(MEMBER_COUNTS_SQL, [
    books.map((book) => book.tag),
    books.map((book) => book.skipTags.join(',')),
    BUILTIN_HEADWORD_PATTERN,
  ]);
  return new Map(rows.map((row) => [row.tag, row.word_count]));
}

/**
 * Creates the missing built-in books and rebuilds the never-studied ones whose word count no longer
 * matches the dictionary (SPEC 6.1). A tag without members (empty dictionary) gets no book. The
 * books are independent, so their transactions run concurrently (eight books ≈ 0.4 s instead of
 * ≈ 1.1 s one after the other); the first failure is rethrown once all of them have finished.
 */
export async function ensureBuiltinBooks(): Promise<void> {
  const existing = await loadBuiltinRows();
  const tags = BUILTIN_BOOK_TAGS.filter((tag) => !existing.get(tag)?.studied);
  if (tags.length === 0) return;
  const counts = await loadMemberCounts(
    tags.map((tag) => ({
      tag,
      skipTags: existing.get(tag)?.skip_tags ?? defaultLayout(tag).skipTags,
    })),
  );
  const stale = tags.filter((tag) => {
    const current = counts.get(tag) ?? 0;
    return current > 0 && current !== existing.get(tag)?.word_count;
  });
  const results = await Promise.allSettled(
    stale.map((tag) => syncBuiltinBook(tag, existing.get(tag)?.id, counts.get(tag) ?? 0)),
  );
  const failure = results.find(
    (result): result is PromiseRejectedResult => result.status === 'rejected',
  );
  if (failure) throw failure.reason;
}
