import { getPool } from '../../database';

/** A word key that is a dictionary headword, with its real inflections. */
export interface DictionaryWord {
  entryId: number;
  headword: string;
  forms: string[];
}

interface DictionaryWordRow {
  word_key: string;
  entry_id: string;
  headword: string;
  forms: string[];
}

// Only real inflections: relation '0' points from an inflected entry to its lemma and '1' holds
// ECDICT type codes ('s', 'pd' …), neither is a spelling of the word.
const DICTIONARY_WORDS_SQL = `
SELECT e.normalized_headword AS word_key,
       e.id::text AS entry_id,
       e.headword,
       COALESCE(array_agg(f.form ORDER BY f.form) FILTER (WHERE f.form IS NOT NULL), '{}') AS forms
  FROM dictionary_entries e
  LEFT JOIN dictionary_forms f
    ON f.entry_id = e.id
   AND f.relation IN ('p', 'd', 'i', '3', 's', 'r', 't')
 WHERE e.normalized_headword = ANY($1::text[])
 GROUP BY e.id`;

/** Dictionary entries whose normalised headword is one of the word keys, keyed by word key. */
export async function loadDictionaryWords(
  wordKeys: readonly string[],
): Promise<Map<string, DictionaryWord>> {
  if (wordKeys.length === 0) return new Map();
  const result = await getPool().query<DictionaryWordRow>(DICTIONARY_WORDS_SQL, [wordKeys]);
  return new Map(
    result.rows.map((row) => [
      row.word_key,
      { entryId: Number(row.entry_id), headword: row.headword, forms: row.forms },
    ]),
  );
}
