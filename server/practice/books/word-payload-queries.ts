import { BUILTIN_BOOK_TAGS } from '../../../src/constants/practice';
import type { ExampleSource, WordBookKind, WordExample } from '../../../src/models/practice';
import { getPool } from '../../database';
import { cleanExampleSentence } from '../media/example-clean';
import { CUSTOM_MEANING_SQL, newestItem } from './word-payload-meaning';

/** Row queries behind word-payload.ts; each helper is one set-based statement. */

export interface SourceRow {
  word_key: string;
  headword: string;
  entry_id: number | null;
  custom_definition: string | null;
}

export interface DictionaryRow {
  id: number;
  normalized_headword: string;
  phonetic_uk: string | null;
  phonetic_us: string | null;
  definition_zh: string | null;
  parts_of_speech: unknown;
}

export interface PoolRow {
  word_key: string;
  definition: string;
}

export interface LearnerItemRow {
  word_key: string;
  headword: string;
  entry_id: number | null;
  phonetic_uk: string | null;
  phonetic_us: string | null;
  definition_zh: string | null;
  custom_definition: string | null;
  last_wrong_at: Date | string | null;
  last_wrong_date: string | null;
  last_wrong_input: string | null;
  last_wrong_mode: string | null;
  wrong_book_id: number | null;
  wrong_book_kind: WordBookKind | null;
  wrong_book_title: string | null;
  wrong_book_key: string | null;
  wrong_chapter_id: number | null;
  wrong_chapter_position: number | null;
  wrong_chapter_title: string | null;
  favorited_at: Date | string | null;
  mastered_at: Date | string | null;
}

interface ExampleRow {
  word_key: string;
  sentence_en: string;
  sentence_zh: string;
  match_text: string;
  source: ExampleSource;
}

/**
 * Per field: learner record → newest book item (one with a meaning first) → dictionary → key; the
 * custom meaning follows `CUSTOM_MEANING_SQL` (book item first, learner copy after deletion).
 */
const SOURCES_BY_KEY_SQL = `
SELECT k.key AS word_key,
       COALESCE(lw.headword, bi.headword, de.headword, k.key) AS headword,
       COALESCE(lw.entry_id, bi.entry_id, de.id)::int AS entry_id,
       ${CUSTOM_MEANING_SQL} AS custom_definition
  FROM unnest($1::text[]) WITH ORDINALITY AS k(key, ord)
  LEFT JOIN learner_words lw ON lw.word_key = k.key
  LEFT JOIN LATERAL (${newestItem('k.key')}) bi ON TRUE
  LEFT JOIN dictionary_entries de ON de.normalized_headword = k.key
 ORDER BY k.ord`;

const LEARNER_ITEMS_SQL = `
SELECT k.key AS word_key,
       COALESCE(lw.headword, dk.headword, k.key) AS headword,
       COALESCE(de.id, dk.id)::int AS entry_id,
       COALESCE(de.phonetic_uk, dk.phonetic_uk) AS phonetic_uk,
       COALESCE(de.phonetic_us, dk.phonetic_us) AS phonetic_us,
       COALESCE(de.definition_zh, dk.definition_zh) AS definition_zh,
       ${CUSTOM_MEANING_SQL} AS custom_definition,
       lw.last_wrong_at, lw.last_wrong_date, lw.last_wrong_input, lw.last_wrong_mode,
       wb.id::int AS wrong_book_id, wb.kind AS wrong_book_kind, wb.title AS wrong_book_title,
       wb.builtin_key AS wrong_book_key,
       wc.id::int AS wrong_chapter_id, wc.position AS wrong_chapter_position,
       wc.title AS wrong_chapter_title,
       lw.favorited_at, lw.mastered_at
  FROM unnest($1::text[]) WITH ORDINALITY AS k(key, ord)
  LEFT JOIN learner_words lw ON lw.word_key = k.key
  LEFT JOIN LATERAL (${newestItem('k.key')}) bi ON TRUE
  LEFT JOIN dictionary_entries de ON de.id = lw.entry_id
  LEFT JOIN dictionary_entries dk ON de.id IS NULL AND dk.normalized_headword = k.key
  LEFT JOIN word_books wb ON wb.id = lw.last_wrong_book_id
  LEFT JOIN word_book_chapters wc ON wc.id = lw.last_wrong_chapter_id
 ORDER BY k.ord`;

/** The meaning a book item shows: its own non-empty meaning, else the dictionary's. */
const ITEM_DEFINITION_SQL = `COALESCE(NULLIF(btrim(i.custom_definition), ''), e.definition_zh)`;

export async function queryChapterSources(chapterId: number): Promise<SourceRow[]> {
  const { rows } = await getPool().query<SourceRow>(
    `SELECT i.word_key, i.headword, i.entry_id::int AS entry_id,
            NULLIF(btrim(i.custom_definition), '') AS custom_definition
       FROM word_book_items i
      WHERE i.chapter_id = $1::bigint
      ORDER BY i.position`,
    [chapterId],
  );
  return rows;
}

export async function querySourcesByKeys(wordKeys: readonly string[]): Promise<SourceRow[]> {
  const { rows } = await getPool().query<SourceRow>(SOURCES_BY_KEY_SQL, [wordKeys]);
  return rows;
}

/** Dictionary entries by id, plus by headword for the keys of sources without an entry id. */
export async function queryDictionaryRows(
  entryIds: readonly number[],
  wordKeys: readonly string[],
): Promise<DictionaryRow[]> {
  const { rows } = await getPool().query<DictionaryRow>(
    `SELECT e.id::int AS id, e.normalized_headword, e.phonetic_uk, e.phonetic_us,
            e.definition_zh, e.parts_of_speech
       FROM dictionary_entries e
      WHERE e.id = ANY($1::bigint[]) OR e.normalized_headword = ANY($2::text[])`,
    [entryIds, wordKeys],
  );
  return rows;
}

/** A stored example; a novel sentence harvested before the clean-up existed is tidied now. */
function toExample(row: ExampleRow): WordExample | undefined {
  const en =
    row.source === 'novel'
      ? cleanExampleSentence(row.sentence_en, row.match_text)
      : row.sentence_en;
  return en === undefined
    ? undefined
    : { en, zh: row.sentence_zh, match: row.match_text, source: row.source };
}

/** The stored example of each word with the best source: user > ai > novel (SPEC 6.5). */
export async function queryBestExamples(
  wordKeys: readonly string[],
): Promise<Map<string, WordExample>> {
  const { rows } = await getPool().query<ExampleRow>(
    `SELECT DISTINCT ON (x.word_key) x.word_key, x.sentence_en, x.sentence_zh, x.match_text, x.source
       FROM word_examples x
      WHERE x.word_key = ANY($1::text[])
      ORDER BY x.word_key, CASE x.source WHEN 'user' THEN 0 WHEN 'ai' THEN 1 ELSE 2 END`,
    [wordKeys],
  );
  return new Map(
    rows.flatMap((row) => {
      const example = toExample(row);
      return example ? [[row.word_key, example] as const] : [];
    }),
  );
}

/** Option pool 2: words of the same book with a meaning, in the deterministic order of `seed`. */
export async function queryBookPool(
  bookId: number,
  excludedKeys: readonly string[],
  seed: string,
  limit: number,
): Promise<PoolRow[]> {
  const { rows } = await getPool().query<PoolRow>(
    `SELECT i.word_key, ${ITEM_DEFINITION_SQL} AS definition
       FROM word_book_items i
       LEFT JOIN dictionary_entries e ON e.id = i.entry_id
      WHERE i.book_id = $1::bigint
        AND NOT (i.word_key = ANY($2::text[]))
        AND btrim(COALESCE(${ITEM_DEFINITION_SQL}, '')) <> ''
      ORDER BY md5(i.word_key || $3::text)
      LIMIT $4::int`,
    [bookId, excludedKeys, seed, limit],
  );
  return rows;
}

/** Option pool 3: dictionary entries with an exam tag and a Chinese definition, `md5(id || seed)`. */
export async function queryDictionaryPool(
  excludedKeys: readonly string[],
  seed: string,
  limit: number,
): Promise<PoolRow[]> {
  const { rows } = await getPool().query<PoolRow>(
    `SELECT e.normalized_headword AS word_key, e.definition_zh AS definition
       FROM dictionary_entries e
      WHERE e.tags && $1::text[]
        AND btrim(COALESCE(e.definition_zh, '')) <> ''
        AND NOT (e.normalized_headword = ANY($2::text[]))
      ORDER BY md5(e.id::text || $3::text)
      LIMIT $4::int`,
    [[...BUILTIN_BOOK_TAGS], excludedKeys, seed, limit],
  );
  return rows;
}

/** Learner list rows in input order; the last-wrong book / chapter only when they still exist. */
export async function queryLearnerItems(wordKeys: readonly string[]): Promise<LearnerItemRow[]> {
  const { rows } = await getPool().query<LearnerItemRow>(LEARNER_ITEMS_SQL, [wordKeys]);
  return rows;
}
