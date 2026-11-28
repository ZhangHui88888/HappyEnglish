import { getPool } from './database';
import type { VocabularyEntry } from '../src/models/learning';

/** Only dictionary data is read here; browsing the vocabulary never queues audio jobs. */
export async function listIeltsVocabulary(): Promise<VocabularyEntry[]> {
  const result = await getPool().query<{
    id: string;
    headword: string;
    definition_zh: string | null;
  }>(`SELECT id::text, headword, definition_zh FROM dictionary_entries
      WHERE EXISTS (SELECT 1 FROM unnest(tags) AS tag WHERE lower(tag) = 'ielts')
      ORDER BY normalized_headword, id`);
  return result.rows.map((row) => ({
    id: Number(row.id),
    headword: row.headword,
    definitionZh: row.definition_zh ?? '',
  }));
}
