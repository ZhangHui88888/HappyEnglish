import type { PoolClient } from 'pg';
import type { PracticeStory, StoryInput, StorySentence } from '../../../src/models/practice-plan';
import { getPool, withTransaction } from '../../database';
import { HttpError } from '../../http-helpers';
import { createListeningMaterial } from '../listening/listening-service';

const STORY_COLUMNS = 'id, title, words, sentences, model_name, material_id, created_at';

interface StoryRow {
  id: string;
  title: string;
  words: string[];
  sentences: StorySentence[];
  model_name: string;
  material_id: string | null;
  created_at: Date | string;
}

function storyNotFound(id: number): HttpError {
  return new HttpError(404, 'story_not_found', `故事 ${id} 不存在`);
}

function toStory(row: StoryRow): PracticeStory {
  return {
    id: Number(row.id),
    title: row.title,
    words: row.words,
    sentences: row.sentences,
    modelName: row.model_name,
    ...(row.material_id === null ? {} : { materialId: Number(row.material_id) }),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

function returnedRow(rows: StoryRow[]): StoryRow {
  const row = rows[0];
  if (!row) throw new Error('practice_stories 写入后没有返回行');
  return row;
}

/** 在调用方的事务里为故事新建一份 `story` 精听材料，返回材料 id。 */
async function createStoryMaterial(
  story: { title: string; sentences: StorySentence[] },
  client: PoolClient,
): Promise<number> {
  const material = await createListeningMaterial(
    {
      sourceType: 'story',
      title: story.title,
      sentences: story.sentences.map(({ en, zh }) => ({ en, zh })),
    },
    client,
  );
  return material.id;
}

/** 保存故事并在同一个事务里建好它的精听材料；任何一步失败都整体回滚。 */
export function createStory(input: StoryInput): Promise<PracticeStory> {
  return withTransaction(async (client) => {
    const materialId = await createStoryMaterial(input, client);
    const { rows } = await client.query<StoryRow>(
      `INSERT INTO practice_stories (title, words, sentences, model_name, material_id)
       VALUES ($1, $2::text[], $3::jsonb, $4, $5)
       RETURNING ${STORY_COLUMNS}`,
      [input.title, input.words, JSON.stringify(input.sentences), input.modelName, materialId],
    );
    return toStory(returnedRow(rows));
  });
}

/** 全部故事，最新的在前。 */
export async function listStories(): Promise<PracticeStory[]> {
  const { rows } = await getPool().query<StoryRow>(
    `SELECT ${STORY_COLUMNS} FROM practice_stories ORDER BY created_at DESC, id DESC`,
  );
  return rows.map(toStory);
}

export async function getStory(id: number): Promise<PracticeStory> {
  const { rows } = await getPool().query<StoryRow>(
    `SELECT ${STORY_COLUMNS} FROM practice_stories WHERE id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) throw storyNotFound(id);
  return toStory(row);
}

/**
 * 精听材料被删掉后（外键 ON DELETE SET NULL 把 material_id 置空）重新建一份并关联；
 * 关联的材料还在时原样返回故事。行锁保证并发请求只建一份。
 */
export function ensureStoryMaterial(id: number): Promise<PracticeStory> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<StoryRow>(
      `SELECT ${STORY_COLUMNS} FROM practice_stories WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const row = rows[0];
    if (!row) throw storyNotFound(id);
    if (row.material_id !== null) return toStory(row);
    const materialId = await createStoryMaterial(row, client);
    const updated = await client.query<StoryRow>(
      `UPDATE practice_stories SET material_id = $2 WHERE id = $1 RETURNING ${STORY_COLUMNS}`,
      [id, materialId],
    );
    return toStory(returnedRow(updated.rows));
  });
}

/** 只删故事；它的精听材料（以及上面的学习记录）保留。 */
export async function deleteStory(id: number): Promise<void> {
  const result = await getPool().query('DELETE FROM practice_stories WHERE id = $1', [id]);
  if (!result.rowCount) throw storyNotFound(id);
}
