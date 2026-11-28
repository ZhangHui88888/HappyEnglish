import { getPool } from '../../database';

// 旧版词库的“已掌握”只存了词典 id。不存在的 id 由 JOIN 跳过（不会触发外键错误）；
// 已掌握的行不再改动，所以重复导入返回 0，原来的 mastered_at 也保留。改成已掌握的旧行顺带补上
// 缺失的 entry_id。
const IMPORT_SQL = `INSERT INTO learner_words (word_key, headword, entry_id, is_mastered, mastered_at)
SELECT e.normalized_headword, e.headword, e.id, TRUE, now()
  FROM (SELECT DISTINCT id FROM unnest($1::bigint[]) AS ids(id)) ids
  JOIN dictionary_entries e ON e.id = ids.id
ON CONFLICT (word_key) DO UPDATE
   SET is_mastered = TRUE, mastered_at = now(), in_review = FALSE, updated_at = now(),
       entry_id = COALESCE(learner_words.entry_id, EXCLUDED.entry_id)
 WHERE NOT learner_words.is_mastered`;

// entry_id 为空的行（建行时词典里还没有这个词，例如先建自定义词书、后导入词典）按 word_key
// 对上词典的 normalized_headword，和列表、练习里补词典信息的规则一致。
const MASTERED_ENTRY_IDS_SQL = `SELECT DISTINCT COALESCE(lw.entry_id, e.id) AS entry_id
  FROM learner_words lw
  LEFT JOIN dictionary_entries e ON lw.entry_id IS NULL AND e.normalized_headword = lw.word_key
 WHERE lw.is_mastered AND COALESCE(lw.entry_id, e.id) IS NOT NULL
 ORDER BY entry_id`;

/** GET /words/mastered-entry-ids：已掌握单词的词典 entry_id（自己的，或按 word_key 找到的），升序。 */
export async function listMasteredEntryIds(): Promise<number[]> {
  const { rows } = await getPool().query<{ entry_id: string }>(MASTERED_ENTRY_IDS_SQL);
  return rows.map((row) => Number(row.entry_id));
}

/** POST /words/mastered-entry-ids/import：返回新建或由“未掌握”改成“已掌握”的行数。 */
export async function importMasteredEntryIds(entryIds: number[]): Promise<number> {
  if (entryIds.length === 0) return 0;
  const result = await getPool().query(IMPORT_SQL, [entryIds]);
  return result.rowCount ?? 0;
}
