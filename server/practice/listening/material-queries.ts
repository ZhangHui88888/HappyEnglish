import type {
  ListeningMaterialDetail,
  ListeningMaterialSummary,
  ListeningSource,
} from '../../../src/models/practice-listening';
import { materialNames } from '../../../src/shared/sentence-diff';
import { getPool } from '../../database';
import { HttpError } from '../../http-helpers';
import {
  SENTENCE_COLUMNS,
  toListeningSentence,
  toMaterialSummary,
  type MaterialRow,
  type Queryable,
  type SentenceRow,
} from './listening-rows';

/** 材料行加上按句子汇总的进度；averageAccuracy = 听写过的句子 dictation_last 的平均值。 */
const SUMMARY_SQL = `
SELECT m.id::int AS id, m.source_type, m.title, m.book_id, m.chapter_id, m.book_title,
  m.sentence_count, m.word_count, m.last_studied_at, m.created_at,
  p.rated, p.understood, p.fuzzy, p.lost, p.dictated, p.average_accuracy
FROM listening_materials m
CROSS JOIN LATERAL (
  SELECT count(s.rating)::int AS rated,
    count(*) FILTER (WHERE s.rating = 'understood')::int AS understood,
    count(*) FILTER (WHERE s.rating = 'fuzzy')::int AS fuzzy,
    count(*) FILTER (WHERE s.rating = 'lost')::int AS lost,
    count(*) FILTER (WHERE s.dictation_attempts > 0)::int AS dictated,
    (avg(s.dictation_last::numeric) FILTER (WHERE s.dictation_attempts > 0))::float8 AS average_accuracy
  FROM listening_sentences s
  WHERE s.material_id = m.id
) p`;

function materialNotFound(id: number): HttpError {
  return new HttpError(404, 'material_not_found', `精听材料 ${id} 不存在`);
}

/** 全部材料（可按来源过滤），最近学习或新建的在前。 */
export async function listMaterials(source?: ListeningSource): Promise<ListeningMaterialSummary[]> {
  const { rows } = await getPool().query<MaterialRow>(
    `${SUMMARY_SQL}
     WHERE ($1::text IS NULL OR m.source_type = $1::text)
     ORDER BY COALESCE(m.last_studied_at, m.created_at) DESC, m.id DESC`,
    [source ?? null],
  );
  return rows.map(toMaterialSummary);
}

async function loadMaterialSummary(
  id: number,
  db: Queryable = getPool(),
): Promise<ListeningMaterialSummary> {
  const { rows } = await db.query<MaterialRow>(`${SUMMARY_SQL} WHERE m.id = $1`, [id]);
  const row = rows[0];
  if (!row) throw materialNotFound(id);
  return toMaterialSummary(row);
}

/** 材料详情：按 ordinal 排好的句子，以及材料里的人名（小写，只作提示）。 */
export async function loadMaterialDetail(
  id: number,
  db: Queryable = getPool(),
): Promise<ListeningMaterialDetail> {
  const summary = await loadMaterialSummary(id, db);
  const { rows } = await db.query<SentenceRow>(
    `SELECT ${SENTENCE_COLUMNS} FROM listening_sentences s WHERE s.material_id = $1 ORDER BY s.ordinal`,
    [id],
  );
  const sentences = rows.map(toListeningSentence);
  const names = materialNames(sentences.map((sentence) => sentence.textEn));
  return { ...summary, sentences, names: [...names] };
}

export async function renameMaterial(id: number, title: string): Promise<ListeningMaterialSummary> {
  const result = await getPool().query(
    'UPDATE listening_materials SET title = $2, updated_at = now() WHERE id = $1',
    [id, title],
  );
  if (!result.rowCount) throw materialNotFound(id);
  return loadMaterialSummary(id);
}

/** 删除材料，句子随外键级联删除；故事上的 material_id 由外键置空。 */
export async function deleteMaterial(id: number): Promise<void> {
  const result = await getPool().query('DELETE FROM listening_materials WHERE id = $1', [id]);
  if (!result.rowCount) throw materialNotFound(id);
}
