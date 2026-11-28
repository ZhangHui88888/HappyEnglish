import type { WordExample } from '../../../src/models/practice';
import { toWordKey } from '../../../src/shared/practice-words';
import { withTransaction } from '../../database';
import { cleanExampleSentence } from './example-clean';
import { harvestPattern, wordVariants } from './example-match';
import { loadDictionaryWords, type DictionaryWord } from './word-forms';

/**
 * POST /examples/harvest (SPEC 6.5): example sentences for dictionary words taken from the
 * user's translated novel chapters. Ten words per batch, each batch in its own transaction
 * with a 1.5 s statement timeout; the run stops after 2.5 s in total or at the first cancelled
 * statement and returns what earlier batches stored. The candidates are tidied before they are
 * stored (`example-clean.ts`): the first one per word that survives the clean-up is kept.
 */

const WORDS_PER_STATEMENT = 10;
const TOTAL_BUDGET_MS = 2500;
const STATEMENT_TIMEOUT_SQL = "SET LOCAL statement_timeout = '1500ms'";
const QUERY_CANCELED = '57014';

// Candidates: sentences of at most 20 chapters listed for the entry; the three shortest ones
// of 25–160 characters (from different chapters) that contain the headword or an inflection
// as a whole word, shortest first. The chapters drive a LATERAL lookup per chapter, so the
// regex only ever runs over the sentences of those chapters (index on
// translation_sentences.chapter_id), never over the whole table.
const CANDIDATES_SQL = `
WITH words AS (
  SELECT w.word_key, w.entry_id, w.pattern
    FROM unnest($1::text[], $2::bigint[], $3::text[]) AS w(word_key, entry_id, pattern)
   WHERE NOT EXISTS (
           SELECT 1 FROM word_examples x WHERE x.word_key = w.word_key AND x.source = 'novel'
         )
)
SELECT w.word_key, s.sentence_text, s.source_ref,
       (regexp_match(s.sentence_text, w.pattern, 'i'))[1] AS match_text
  FROM words w
  CROSS JOIN LATERAL (
    SELECT hit.sentence_text, hit.source_ref, hit.chapter_id, hit.paragraph_id, hit.ordinal
      FROM (
             SELECT cv.chapter_id
               FROM chapter_vocabulary cv
              WHERE cv.entry_id = w.entry_id
              ORDER BY cv.occurrence_count DESC, cv.chapter_id
              LIMIT 20
           ) chapters
      CROSS JOIN LATERAL (
        SELECT ts.sentence_text, ts.chapter_id, ts.paragraph_id, ts.ordinal,
               concat_ws(':', ts.book_id, ts.chapter_id, ts.paragraph_id) AS source_ref
          FROM translation_sentences ts
         WHERE ts.chapter_id = chapters.chapter_id
           AND char_length(ts.sentence_text) BETWEEN 25 AND 160
           AND ts.sentence_text ~* w.pattern
         ORDER BY char_length(ts.sentence_text), ts.paragraph_id, ts.ordinal
         LIMIT 1
      ) hit
     ORDER BY char_length(hit.sentence_text), hit.chapter_id, hit.paragraph_id, hit.ordinal
     LIMIT 3
  ) s
 ORDER BY w.word_key, char_length(s.sentence_text), s.chapter_id, s.paragraph_id, s.ordinal`;

const INSERT_SQL = `
INSERT INTO word_examples (word_key, sentence_en, match_text, source, source_ref)
SELECT e.word_key, e.sentence_en, e.match_text, 'novel', e.source_ref
  FROM unnest($1::text[], $2::text[], $3::text[], $4::text[])
       AS e(word_key, sentence_en, match_text, source_ref)
ON CONFLICT (word_key, source) DO NOTHING
RETURNING word_key, sentence_en, sentence_zh, match_text`;

interface HarvestTarget {
  wordKey: string;
  entryId: number;
  pattern: string;
}

interface CandidateRow {
  word_key: string;
  sentence_text: string;
  source_ref: string;
  match_text: string | null;
}

interface HarvestRow {
  word_key: string;
  sentence_en: string;
  sentence_zh: string;
  match_text: string;
}

interface CleanExample {
  wordKey: string;
  sentence: string;
  match: string;
  sourceRef: string;
}

function harvestTargets(
  wordKeys: readonly string[],
  words: Map<string, DictionaryWord>,
): HarvestTarget[] {
  return wordKeys.flatMap((wordKey) => {
    const word = words.get(wordKey);
    if (!word) return [];
    const variants = wordVariants([wordKey, word.headword, ...word.forms]);
    return [{ wordKey, entryId: word.entryId, pattern: harvestPattern(variants) }];
  });
}

/** Per word, the first candidate (shortest first) that is still a sentence after the clean-up. */
function cleanCandidates(rows: readonly CandidateRow[]): CleanExample[] {
  const chosen = new Map<string, CleanExample>();
  for (const row of rows) {
    const sentence = row.match_text ? cleanExampleSentence(row.sentence_text, row.match_text) : '';
    if (!sentence || !row.match_text || chosen.has(row.word_key)) continue;
    chosen.set(row.word_key, {
      wordKey: row.word_key,
      sentence,
      match: row.match_text,
      sourceRef: row.source_ref,
    });
  }
  return [...chosen.values()];
}

function isStatementTimeout(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === QUERY_CANCELED
  );
}

/** Rows stored by one batch, or undefined when the statement timeout cancelled it. */
async function harvestBatch(batch: readonly HarvestTarget[]): Promise<HarvestRow[] | undefined> {
  try {
    return await withTransaction(async (client) => {
      await client.query(STATEMENT_TIMEOUT_SQL);
      const candidates = await client.query<CandidateRow>(CANDIDATES_SQL, [
        batch.map((target) => target.wordKey),
        batch.map((target) => target.entryId),
        batch.map((target) => target.pattern),
      ]);
      const examples = cleanCandidates(candidates.rows);
      if (examples.length === 0) return [];
      const stored = await client.query<HarvestRow>(INSERT_SQL, [
        examples.map((example) => example.wordKey),
        examples.map((example) => example.sentence),
        examples.map((example) => example.match),
        examples.map((example) => example.sourceRef),
      ]);
      return stored.rows;
    });
  } catch (error) {
    if (isStatementTimeout(error)) return undefined;
    throw error;
  }
}

/**
 * Finds and stores (source `novel`) an example for each word key that is a dictionary headword
 * and has no novel example yet. Returns only the examples stored by this call, keyed by word key.
 */
export async function harvestExamples(
  wordKeys: readonly string[],
): Promise<Record<string, WordExample>> {
  const startedAt = performance.now();
  const keys = [...new Set(wordKeys.map(toWordKey).filter(Boolean))];
  const targets = harvestTargets(keys, await loadDictionaryWords(keys));
  const found = new Map<string, WordExample>();
  for (let start = 0; start < targets.length; start += WORDS_PER_STATEMENT) {
    if (performance.now() - startedAt >= TOTAL_BUDGET_MS) break;
    const rows = await harvestBatch(targets.slice(start, start + WORDS_PER_STATEMENT));
    if (!rows) break;
    for (const row of rows) {
      found.set(row.word_key, {
        en: row.sentence_en,
        zh: row.sentence_zh,
        match: row.match_text,
        source: 'novel',
      });
    }
  }
  return Object.fromEntries(found);
}
