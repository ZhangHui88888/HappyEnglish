import type { PoolClient } from 'pg';
import type {
  ListeningMaterialDetail,
  ListeningSource,
} from '../../../src/models/practice-listening';
import { withTransaction } from '../../database';
import { HttpError } from '../../http-helpers';
import type { Queryable } from './listening-rows';
import {
  customTextSentences,
  sentencesContentHash,
  totalWords,
  type MaterialSentenceInput,
} from './material-content';
import { loadMaterialDetail } from './material-queries';

/** 要写入的一份材料：材料行的字段加上按顺序排好的句子。 */
export interface MaterialRecord {
  sourceType: ListeningSource;
  title: string;
  bookId?: string;
  chapterId?: string;
  bookTitle?: string;
  contentHash: string;
  sentences: MaterialSentenceInput[];
}

/** 章节材料唯一：撞上 uq_listening_materials_chapter 时不插入，由调用方处理已有的那份。 */
const CHAPTER_CONFLICT_SQL = "ON CONFLICT (chapter_id) WHERE source_type = 'chapter' DO NOTHING";

/** 写入材料行，返回新 id；ignoreChapterConflict 时章节已有材料则返回 undefined。 */
export async function insertMaterialRow(
  db: Queryable,
  record: MaterialRecord,
  ignoreChapterConflict = false,
): Promise<number | undefined> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO listening_materials
       (source_type, title, book_id, chapter_id, book_title, content_hash, sentence_count, word_count)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ${ignoreChapterConflict ? CHAPTER_CONFLICT_SQL : ''}
     RETURNING id::int AS id`,
    [
      record.sourceType,
      record.title,
      record.bookId ?? null,
      record.chapterId ?? null,
      record.bookTitle ?? null,
      record.contentHash,
      record.sentences.length,
      totalWords(record.sentences),
    ],
  );
  return rows[0]?.id;
}

/** 一条语句写入全部句子，ordinal 从 1 起按数组顺序编号。 */
export async function insertSentences(
  db: Queryable,
  materialId: number,
  sentences: MaterialSentenceInput[],
): Promise<void> {
  await db.query(
    `INSERT INTO listening_sentences (material_id, ordinal, text_en, text_zh, paragraph_key)
     SELECT $1, s.ordinal, s.text_en, s.text_zh, s.paragraph_key
     FROM unnest($2::text[], $3::text[], $4::text[])
       WITH ORDINALITY AS s(text_en, text_zh, paragraph_key, ordinal)`,
    [
      materialId,
      sentences.map((sentence) => sentence.en),
      sentences.map((sentence) => sentence.zh),
      sentences.map((sentence) => sentence.paragraphKey ?? null),
    ],
  );
}

/**
 * 新建一份精听材料及其句子（句子原样保存，不再切分）；传入 client 时在调用方的事务里执行，
 * 否则自开事务。
 */
export function createListeningMaterial(
  input: {
    sourceType: ListeningSource;
    title: string;
    sentences: Array<{ en: string; zh: string; paragraphKey?: string }>;
    bookId?: string;
    chapterId?: string;
    bookTitle?: string;
  },
  client?: PoolClient,
): Promise<{ id: number; sentenceCount: number }> {
  const record: MaterialRecord = { ...input, contentHash: sentencesContentHash(input.sentences) };
  const create = async (db: Queryable) => {
    if (!record.sentences.length) {
      throw new HttpError(400, 'validation_failed', '精听材料至少要有一个句子');
    }
    const id = await insertMaterialRow(db, record);
    if (id === undefined) throw new Error('listening_materials 写入后没有返回 id');
    await insertSentences(db, id, record.sentences);
    return { id, sentenceCount: record.sentences.length };
  };
  return client ? create(client) : withTransaction(create);
}

/** 用粘贴的英文新建 custom 材料；切不出任何句子时算校验失败。 */
export async function createCustomMaterial(input: {
  title: string;
  text: string;
}): Promise<ListeningMaterialDetail> {
  const sentences = customTextSentences(input.text);
  if (!sentences.length) {
    throw new HttpError(400, 'validation_failed', '文本里没有可听写的英文句子');
  }
  const { id } = await createListeningMaterial({
    sourceType: 'custom',
    title: input.title,
    sentences,
  });
  return loadMaterialDetail(id);
}
