/**
 * Which custom meaning a word looked up by key shows (review, mistake and saved-word sessions,
 * the learner lists and their text search). Chapter sessions read their own book items instead.
 */

/** The newest book item of the word `key`, one with a meaning first (body of a LATERAL join `bi`). */
export const newestItem = (
  key: string,
): string => `SELECT i.headword, i.entry_id, i.custom_definition
      FROM word_book_items i
     WHERE i.word_key = ${key}
     ORDER BY (btrim(COALESCE(i.custom_definition, '')) <> '') DESC, i.id DESC
     LIMIT 1`;

/**
 * The custom meaning of a word, given the LATERAL `bi` (`newestItem`) and its learner row `lw`:
 * while any book holds the word, the newest book item's non-empty meaning (an edited custom book
 * wins; NULL = the dictionary's); only when no book holds it any more, the copy the learner row
 * took when the word was first practised.
 */
export const CUSTOM_MEANING_SQL = `CASE WHEN bi.headword IS NULL THEN NULLIF(btrim(lw.custom_definition), '')
            ELSE NULLIF(btrim(bi.custom_definition), '') END`;

/**
 * The definition a learner list shows for the row `lw` (as `toLearnerWordItem` builds it): the
 * custom meaning, else the dictionary entry's definition. A scalar subquery, for text search.
 */
export const LEARNER_DEFINITION_SQL = `(SELECT COALESCE(${CUSTOM_MEANING_SQL}, de.definition_zh, dk.definition_zh)
     FROM (SELECT 1) AS one
     LEFT JOIN LATERAL (${newestItem('lw.word_key')}) bi ON TRUE
     LEFT JOIN dictionary_entries de ON de.id = lw.entry_id
     LEFT JOIN dictionary_entries dk ON de.id IS NULL AND dk.normalized_headword = lw.word_key)`;
