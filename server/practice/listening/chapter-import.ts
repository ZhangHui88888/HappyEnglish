import type { PoolClient } from 'pg';
import type { Paragraph } from '../../../src/models/novel';
import type { ChapterImportResult } from '../../../src/models/practice-listening';
import { loadChapterParagraphs } from '../../chapter-content-loader';
import { withTransaction } from '../../database';
import { HttpError } from '../../http-helpers';
import { loadChapterMeta } from './chapter-sql';
import { insertMaterialRow, insertSentences, type MaterialRecord } from './listening-service';
import { chapterParagraphUnits, contentHash, totalWords, unitSentences } from './material-content';
import { loadMaterialDetail } from './material-queries';

/** loadChapterParagraphs 约定的报错：章节不存在或不属于这本书。 */
const MISSING_CHAPTER_MESSAGE = '章节不存在或不属于当前书籍';

export interface ChapterImportInput {
  bookId: string;
  chapterId: string;
  replace: boolean;
}

type ImportStatus = ChapterImportResult['status'];

interface ExistingMaterialRow {
  id: number;
  content_hash: string;
  has_progress: boolean;
}

const LOCK_CHAPTER_MATERIAL_SQL = `
SELECT m.id::int AS id, m.content_hash,
  EXISTS (
    SELECT 1 FROM listening_sentences s
    WHERE s.material_id = m.id AND (s.rating IS NOT NULL OR s.dictation_attempts > 0)
  ) AS has_progress
FROM listening_materials m
WHERE m.source_type = 'chapter' AND m.chapter_id = $1
FOR UPDATE OF m`;

function chapterNotFound(chapterId: string): HttpError {
  return new HttpError(404, 'chapter_not_found', `章节 ${chapterId} 不存在或不属于该书`);
}

async function chapterParagraphs(bookId: string, chapterId: string): Promise<Paragraph[]> {
  try {
    return await loadChapterParagraphs(bookId, chapterId);
  } catch (error) {
    if (error instanceof Error && error.message === MISSING_CHAPTER_MESSAGE) {
      throw chapterNotFound(chapterId);
    }
    throw error;
  }
}

/** 读章节、按书的翻译方向取英文侧并切句；没有英文时 400 chapter_not_translated。 */
async function chapterRecord(input: ChapterImportInput): Promise<MaterialRecord> {
  const paragraphs = await chapterParagraphs(input.bookId, input.chapterId);
  const meta = await loadChapterMeta(input.bookId, input.chapterId);
  if (!meta) throw chapterNotFound(input.chapterId);
  const units = meta.side ? chapterParagraphUnits(paragraphs, meta.side) : [];
  const sentences = unitSentences(units);
  if (!sentences.length) {
    throw new HttpError(400, 'chapter_not_translated', `章节 ${input.chapterId} 没有英文文本`);
  }
  return {
    sourceType: 'chapter',
    title: meta.chapterTitle || meta.bookTitle || input.chapterId,
    bookId: input.bookId,
    chapterId: input.chapterId,
    ...(meta.bookTitle ? { bookTitle: meta.bookTitle } : {}),
    contentHash: contentHash(units.map((unit) => [unit.key, unit.en, unit.zh])),
    sentences,
  };
}

/** 内容相同：只同步书的归属和书名（标题可能被用户改过，保持不变）。 */
async function refreshSource(
  client: PoolClient,
  id: number,
  record: MaterialRecord,
): Promise<void> {
  await client.query(
    `UPDATE listening_materials SET book_id = $2, book_title = $3
     WHERE id = $1 AND (book_id IS DISTINCT FROM $2 OR book_title IS DISTINCT FROM $3)`,
    [id, record.bookId ?? null, record.bookTitle ?? null],
  );
}

/** 内容变了：换掉全部句子（进度随旧句子一起删除），材料 id 和标题不变。 */
async function replaceContent(
  client: PoolClient,
  id: number,
  record: MaterialRecord,
): Promise<void> {
  await client.query('DELETE FROM listening_sentences WHERE material_id = $1', [id]);
  await client.query(
    `UPDATE listening_materials
     SET book_id = $2, book_title = $3, content_hash = $4, sentence_count = $5, word_count = $6,
       updated_at = now()
     WHERE id = $1`,
    [
      id,
      record.bookId ?? null,
      record.bookTitle ?? null,
      record.contentHash,
      record.sentences.length,
      totalWords(record.sentences),
    ],
  );
  await insertSentences(client, id, record.sentences);
}

async function saveChapterMaterial(
  client: PoolClient,
  record: MaterialRecord,
  replace: boolean,
): Promise<{ id: number; status: ImportStatus }> {
  const createdId = await insertMaterialRow(client, record, true);
  if (createdId !== undefined) {
    await insertSentences(client, createdId, record.sentences);
    return { id: createdId, status: 'created' };
  }
  const { rows } = await client.query<ExistingMaterialRow>(LOCK_CHAPTER_MATERIAL_SQL, [
    record.chapterId,
  ]);
  const existing = rows[0];
  if (!existing) throw new HttpError(409, 'conflict', '章节材料正在被同时修改');
  if (existing.content_hash === record.contentHash) {
    await refreshSource(client, existing.id, record);
    return { id: existing.id, status: 'reused' };
  }
  if (existing.has_progress && !replace) {
    throw new HttpError(409, 'material_changed', '章节内容已变化，而材料已有学习进度');
  }
  await replaceContent(client, existing.id, record);
  return { id: existing.id, status: 'replaced' };
}

/**
 * 把一章导入为精听材料：没有 → created；内容相同 → reused；内容变了且没有进度（或 replace）
 * → replaced；内容变了又有进度 → 409 material_changed。
 */
export async function importChapterMaterial(
  input: ChapterImportInput,
): Promise<ChapterImportResult> {
  const record = await chapterRecord(input);
  return withTransaction(async (client) => {
    const saved = await saveChapterMaterial(client, record, input.replace);
    return { material: await loadMaterialDetail(saved.id, client), status: saved.status };
  });
}
