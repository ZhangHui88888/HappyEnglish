/**
 * SQL of the built-in word books (SPEC 6.1).
 *
 * Members of the book for tag T: dictionary entries tagged T (GIN `tags @>` / `&&`, never
 * `unnest`) whose headword matches `BUILTIN_HEADWORD_PATTERN` and that have a Chinese definition,
 * minus inflected duplicates: an entry whose `exchange` names a lemma (`0:<lemma>`) other than
 * itself is dropped when that lemma is a member too. Members carrying a skip tag are counted as
 * skipped instead of being listed.
 */

/** Headwords a built-in book accepts (passed as a parameter, so the quote needs no escaping). */
export const BUILTIN_HEADWORD_PATTERN = "^[A-Za-z][A-Za-z' -]*$";

const LEMMA_SQL = `lower(substring(e.exchange->>'raw' FROM '(?:^|/)0:([^/]+)'))`;

/** Ranks of the `frequency` order: `NULLIF(<rank>::int, 0)`, guarded against non-numeric data. */
function rankSql(field: 'frequency' | 'bnc'): string {
  return `NULLIF(CASE WHEN e.raw_data->>'${field}' ~ '^[0-9]{1,9}$'
                      THEN (e.raw_data->>'${field}')::int END, 0)`;
}

/**
 * Current member counts of several books in one pass over the tagged entries.
 * $1 tags, $2 skip tags per book joined with ',' (same order as $1), $3 headword pattern.
 * Rows: `{ tag, word_count }`; a tag without any member gives no row.
 */
export const MEMBER_COUNTS_SQL = `
WITH wanted AS (
  SELECT w.tag, string_to_array(w.skip, ',') AS skip
    FROM unnest($1::text[], $2::text[]) AS w(tag, skip)
),
base AS MATERIALIZED (
  SELECT e.normalized_headword, e.tags, ${LEMMA_SQL} AS lemma
    FROM dictionary_entries e
   WHERE e.tags && $1::text[]
     AND e.headword ~ $3::text
     AND btrim(COALESCE(e.definition_zh, '')) <> ''
),
linked AS (
  SELECT b.tags, l.tags AS lemma_tags
    FROM base b
    LEFT JOIN base l ON l.normalized_headword = b.lemma AND b.lemma <> b.normalized_headword
)
SELECT w.tag, count(*) FILTER (WHERE NOT (k.tags && w.skip))::int AS word_count
  FROM wanted w
  JOIN linked k ON k.tags @> ARRAY[w.tag]
 WHERE k.lemma_tags IS NULL OR NOT (k.lemma_tags @> ARRAY[w.tag])
 GROUP BY w.tag`;

/**
 * Builds the chapters (one generate_series insert) and the items (one INSERT … SELECT with
 * row_number()) of a built-in book from a single snapshot of the dictionary, so the chapter sizes
 * always match the items even while a dictionary import is running.
 * $1 tag, $2 headword pattern, $3 skip tags, $4 book id, $5 words per chapter, $6 word order.
 * One row: `{ word_count, skipped_count }`.
 */
export const FILL_BUILTIN_SQL = `
WITH base AS MATERIALIZED (
  SELECT e.id, e.headword, e.normalized_headword, e.tags, ${LEMMA_SQL} AS lemma,
         ${rankSql('frequency')} AS frequency_rank,
         ${rankSql('bnc')} AS bnc_rank
    FROM dictionary_entries e
   WHERE e.tags @> ARRAY[$1::text]
     AND e.headword ~ $2::text
     AND btrim(COALESCE(e.definition_zh, '')) <> ''
),
members AS (
  SELECT b.*
    FROM base b
    LEFT JOIN base l ON l.normalized_headword = b.lemma AND b.lemma <> b.normalized_headword
   WHERE l.id IS NULL
),
ranked AS MATERIALIZED (
  SELECT m.id, m.headword, m.normalized_headword,
         row_number() OVER (ORDER BY
           CASE WHEN $6::text = 'shuffle' THEN md5(m.id::text || $4::bigint::text) END,
           CASE WHEN $6::text = 'frequency' THEN m.frequency_rank END NULLS LAST,
           CASE WHEN $6::text = 'frequency' THEN m.bnc_rank END NULLS LAST,
           m.normalized_headword) AS rn
    FROM members m
   WHERE NOT (m.tags && $3::text[])
),
chapters AS (
  INSERT INTO word_book_chapters (book_id, position, word_count)
  SELECT $4::bigint, g, LEAST($5::int, total.n - (g - 1) * $5::int)
    FROM (SELECT count(*)::int AS n FROM ranked) AS total,
         generate_series(1, (total.n + $5::int - 1) / $5::int) AS g
  RETURNING id, position
),
items AS (
  INSERT INTO word_book_items (book_id, chapter_id, position, word_key, headword, entry_id)
  SELECT $4::bigint, c.id, ((r.rn - 1) % $5::int + 1)::int, r.normalized_headword, r.headword, r.id
    FROM ranked r
    JOIN chapters c ON c.position = (r.rn - 1) / $5::int + 1
  RETURNING 1
)
SELECT (SELECT count(*) FROM items)::int AS word_count,
       (SELECT count(*) FROM members m WHERE m.tags && $3::text[])::int AS skipped_count`;
