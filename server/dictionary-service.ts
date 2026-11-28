import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { DictionaryAccent, DictionaryEntry } from '../src/models/learning';
import { getPool, withTransaction } from './database';
import { dictionaryLookupCandidates, tokenizeEnglish } from './text-learning';

const WORD_VOICES: Record<DictionaryAccent, string> = {
  'en-GB': 'bf_isabella',
  'en-US': 'af_sarah',
};

interface DictionaryRow {
  id: string;
  headword: string;
  phonetic_uk: string | null;
  phonetic_us: string | null;
  definition_zh: string | null;
  definition_en: string | null;
  parts_of_speech: string[];
  tags: string[];
  matched_form: string;
}

interface AudioRow {
  accent: DictionaryAccent;
  voice_id: string;
  status: 'pending' | 'processing' | 'ready' | 'failed';
  duration_ms: number | null;
  error: string | null;
}

interface PhoneticRow {
  phonetic_uk: string | null;
  phonetic_us: string | null;
}

/** “可靠词条”过滤条件；要求查询里把 dictionary_entries 起别名为 `e`。 */
export const RELIABLE_ENTRY_SQL = `(
  cardinality(e.tags) > 0
  OR COALESCE(e.raw_data->>'collins', '0') <> '0'
  OR COALESCE(e.raw_data->>'bnc', '0') <> '0'
  OR COALESCE(e.raw_data->>'frequency', '0') <> '0'
)`;

function isIeltsTag(tags: string[]): boolean {
  return tags.some((tag) => tag.toLocaleLowerCase('en-US') === 'ielts');
}

export async function lookupDictionaryEntry(word: string): Promise<DictionaryEntry | null> {
  const candidates = dictionaryLookupCandidates(word);
  if (candidates.length === 0) return null;
  const result = await getPool().query<DictionaryRow>(
    `SELECT e.id::text, e.headword, e.phonetic_uk, e.phonetic_us,
            e.definition_zh, e.definition_en, e.parts_of_speech, e.tags,
            COALESCE(f.form, e.headword) AS matched_form
       FROM dictionary_entries e
       LEFT JOIN dictionary_forms f
         ON f.entry_id = e.id AND f.normalized_form = ANY($1::text[])
      WHERE (e.normalized_headword = ANY($1::text[]) OR f.normalized_form IS NOT NULL)
        AND ${RELIABLE_ENTRY_SQL}
      ORDER BY CASE
        -- ECDICT 的独立词形词条可能带有 0:bead 这类反向关系。
        -- 查询 bead 时必须先选 bead 自身，不能被 beaded 的反向词形记录抢走。
        WHEN e.normalized_headword = $2
          AND COALESCE(e.exchange->>'raw', '') !~ '(^|/)0:' THEN 0
        WHEN f.normalized_form = $2 AND e.normalized_headword <> $2 THEN 1
        WHEN e.normalized_headword = $2 THEN 2
        ELSE 3
      END, e.id
      LIMIT 1`,
    [candidates, candidates[0]],
  );
  const row = result.rows[0];
  if (!row) return null;
  const pronunciationResult = await getPool().query<PhoneticRow>(
    `SELECT phonetic_uk, phonetic_us
       FROM dictionary_entries e
      WHERE e.normalized_headword = $1
        AND (e.phonetic_uk IS NOT NULL OR e.phonetic_us IS NOT NULL)
      ORDER BY CASE WHEN ${RELIABLE_ENTRY_SQL} THEN 0 ELSE 1 END, e.id
      LIMIT 1`,
    [candidates[0]],
  );
  const pronunciation = pronunciationResult.rows[0];
  const audioResult = await getPool().query<AudioRow>(
    `SELECT accent, voice_id, status, duration_ms, error
       FROM dictionary_audio WHERE entry_id = $1 ORDER BY accent`,
    [row.id],
  );
  const phoneticUk = pronunciation?.phonetic_uk ?? row.phonetic_uk;
  const phoneticUs = pronunciation?.phonetic_us ?? row.phonetic_us;
  return {
    id: Number(row.id),
    headword: row.headword,
    matchedForm: word,
    ...(phoneticUk ? { phoneticUk } : {}),
    ...(phoneticUs ? { phoneticUs } : {}),
    ...(row.definition_zh ? { definitionZh: row.definition_zh } : {}),
    ...(row.definition_en ? { definitionEn: row.definition_en } : {}),
    partsOfSpeech: row.parts_of_speech ?? [],
    tags: row.tags ?? [],
    isIelts: isIeltsTag(row.tags ?? []),
    audio: audioResult.rows.map((audio) => ({
      accent: audio.accent,
      voiceId: audio.voice_id,
      status: audio.status,
      ...(audio.status === 'ready'
        ? { audioUrl: `/api/dictionary/entries/${row.id}/audio/${audio.accent}` }
        : {}),
      ...(audio.duration_ms === null ? {} : { durationMs: audio.duration_ms }),
      ...(audio.error ? { error: audio.error } : {}),
    })),
  };
}

async function resolveVocabularyEntries(
  client: PoolClient,
  words: string[],
): Promise<Array<{ id: string; normalized: string }>> {
  if (words.length === 0) return [];
  const result = await client.query<{ id: string; normalized: string }>(
    `SELECT selected.id::text, requested.normalized
       FROM UNNEST($1::text[]) AS requested(normalized)
       JOIN LATERAL (
           SELECT candidate.id
             FROM (
             SELECT e.id, 0 AS priority
               FROM dictionary_entries e
              WHERE e.normalized_headword = requested.normalized
                AND COALESCE(e.exchange->>'raw', '') !~ '(^|/)0:'
                AND ${RELIABLE_ENTRY_SQL}
             UNION ALL
             SELECT e.id, 1 AS priority
               FROM dictionary_forms f
               JOIN dictionary_entries e ON e.id = f.entry_id
              WHERE f.normalized_form = requested.normalized
                AND e.normalized_headword <> requested.normalized
                AND ${RELIABLE_ENTRY_SQL}
             UNION ALL
             SELECT e.id, 2 AS priority
               FROM dictionary_entries e
              WHERE e.normalized_headword = requested.normalized
                AND ${RELIABLE_ENTRY_SQL}
           ) candidate
          ORDER BY candidate.priority, candidate.id
          LIMIT 1
       ) selected ON TRUE`,
    [words],
  );
  return result.rows;
}

export async function prepareChapterVocabulary(
  bookId: string,
  chapterId: string,
  translatedTexts: string[],
): Promise<{ matched: number; queuedAudio: number }> {
  const counts = new Map<string, number>();
  for (const text of translatedTexts) {
    for (const token of tokenizeEnglish(text)) {
      counts.set(token.normalized, (counts.get(token.normalized) ?? 0) + 1);
    }
  }
  return withTransaction(async (client) => {
    const entries = await resolveVocabularyEntries(client, [...counts.keys()]);
    const uniqueEntries = new Map<string, { id: string; occurrenceCount: number }>();
    for (const entry of entries) {
      const existing = uniqueEntries.get(entry.id);
      const occurrenceCount = counts.get(entry.normalized) ?? 1;
      uniqueEntries.set(entry.id, {
        id: entry.id,
        occurrenceCount: (existing?.occurrenceCount ?? 0) + occurrenceCount,
      });
    }
    await client.query('DELETE FROM chapter_vocabulary WHERE chapter_id = $1', [chapterId]);
    for (const entry of uniqueEntries.values()) {
      await client.query(
        `INSERT INTO chapter_vocabulary(book_id, chapter_id, entry_id, occurrence_count)
         VALUES ($1, $2, $3, $4)`,
        [bookId, chapterId, entry.id, entry.occurrenceCount],
      );
    }
    await client.query('DELETE FROM book_vocabulary WHERE book_id = $1', [bookId]);
    await client.query(
      `INSERT INTO book_vocabulary(book_id, entry_id, first_chapter_id, occurrence_count)
       SELECT book_id, entry_id, MIN(chapter_id), SUM(occurrence_count)::integer
         FROM chapter_vocabulary WHERE book_id = $1 GROUP BY book_id, entry_id`,
      [bookId],
    );

    let queuedAudio = 0;
    for (const entry of uniqueEntries.values()) {
      for (const [accent, voiceId] of Object.entries(WORD_VOICES) as Array<
        [DictionaryAccent, string]
      >) {
        const contentHash = createHash('sha256')
          .update(`${entry.id}:${accent}:${voiceId}:kokoro-v1`)
          .digest('hex');
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO dictionary_audio(entry_id, accent, voice_id, content_hash)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (entry_id, accent, voice_id, voice_version) DO NOTHING
           RETURNING id::text`,
          [entry.id, accent, voiceId, contentHash],
        );
        const audioId = inserted.rows[0]?.id;
        if (!audioId) continue;
        await client.query(
          `INSERT INTO media_jobs(id, job_type, priority, payload)
           VALUES ($1, 'dictionary_audio', 400, $2::jsonb)`,
          [randomUUID(), JSON.stringify({ audioId })],
        );
        queuedAudio++;
      }
    }
    return { matched: uniqueEntries.size, queuedAudio };
  });
}
