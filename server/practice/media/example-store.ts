import type { ExampleInput } from '../../../src/models/practice';
import { getPool } from '../../database';
import { HttpError } from '../../http-helpers';
import { findWholeWordMatch } from './example-match';
import { loadDictionaryWords, type DictionaryWord } from './word-forms';

/** PUT /examples and GET /examples/missing. */

const UPSERT_EXAMPLES_SQL = `
INSERT INTO word_examples (word_key, sentence_en, sentence_zh, match_text, source)
SELECT w.word_key, w.sentence_en, w.sentence_zh, w.match_text, w.source
  FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])
       AS w(word_key, sentence_en, sentence_zh, match_text, source)
ON CONFLICT (word_key, source) DO UPDATE
   SET sentence_en = EXCLUDED.sentence_en,
       sentence_zh = EXCLUDED.sentence_zh,
       match_text = EXCLUDED.match_text,
       source_ref = NULL`;

// One row per existing chapter (none for an unknown id); items that have an example of any
// source are left out of the aggregate.
const MISSING_EXAMPLES_SQL = `
SELECT COALESCE(
         array_agg(i.word_key ORDER BY i.position) FILTER (WHERE i.word_key IS NOT NULL),
         '{}'
       ) AS word_keys
  FROM word_book_chapters c
  LEFT JOIN word_book_items i
    ON i.chapter_id = c.id
   AND NOT EXISTS (SELECT 1 FROM word_examples x WHERE x.word_key = i.word_key)
 WHERE c.id = $1
 GROUP BY c.id`;

interface ExampleRow {
  wordKey: string;
  en: string;
  zh: string;
  match: string;
  source: string;
}

/** The given match or, without one, the headword and its inflections (or the bare key). */
function matchCandidates(input: ExampleInput, word: DictionaryWord | undefined): string[] {
  if (input.match) return [input.match];
  return word ? [input.wordKey, word.headword, ...word.forms] : [input.wordKey];
}

/** Dictionary spellings are only needed for the items that came without a match. */
async function wordsWithoutMatch(
  inputs: readonly ExampleInput[],
): Promise<Map<string, DictionaryWord>> {
  const keys = new Set(inputs.filter((input) => !input.match).map((input) => input.wordKey));
  return await loadDictionaryWords([...keys]);
}

/**
 * Upserts one example per (word key, source); the last item wins inside a request. An item is
 * skipped when no whole-word occurrence of its match (given, or the headword / an inflection)
 * is found in `en`; the stored match is the substring exactly as written in `en`.
 */
export async function saveExamples(
  inputs: readonly ExampleInput[],
): Promise<{ saved: number; skipped: number }> {
  const words = await wordsWithoutMatch(inputs);
  const rows = new Map<string, ExampleRow>();
  for (const input of inputs) {
    const match = findWholeWordMatch(input.en, matchCandidates(input, words.get(input.wordKey)));
    if (match) rows.set(`${input.source}:${input.wordKey}`, { ...input, match });
  }
  const values = [...rows.values()];
  if (values.length === 0) return { saved: 0, skipped: inputs.length };
  const result = await getPool().query(UPSERT_EXAMPLES_SQL, [
    values.map((row) => row.wordKey),
    values.map((row) => row.en),
    values.map((row) => row.zh),
    values.map((row) => row.match),
    values.map((row) => row.source),
  ]);
  const saved = result.rowCount ?? values.length;
  return { saved, skipped: inputs.length - saved };
}

/** Word keys of the chapter, in chapter order, that have no example of any source. */
export async function listMissingExampleKeys(chapterId: number): Promise<string[]> {
  const result = await getPool().query<{ word_keys: string[] }>(MISSING_EXAMPLES_SQL, [chapterId]);
  const row = result.rows[0];
  if (!row) throw new HttpError(404, 'chapter_not_found', '章节不存在');
  return row.word_keys;
}
