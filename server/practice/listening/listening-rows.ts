import type { PoolClient } from 'pg';
import type {
  ComprehensionRating,
  ListeningMaterialSummary,
  ListeningProgress,
  ListeningSentence,
  ListeningSource,
  SentenceErrorItem,
} from '../../../src/models/practice-listening';

/** 连接池或事务里的连接：只用到 query。 */
export type Queryable = Pick<PoolClient, 'query'>;

/** listening_sentences（别名 s）里 toListeningSentence 读取的列。 */
export const SENTENCE_COLUMNS = `s.id::int AS id, s.ordinal, s.text_en, s.text_zh, s.paragraph_key,
  s.rating, s.dictation_attempts, s.dictation_best, s.dictation_last, s.last_input, s.in_error_book`;

export interface SentenceRow {
  id: number;
  ordinal: number;
  text_en: string;
  text_zh: string;
  paragraph_key: string | null;
  rating: ComprehensionRating | null;
  dictation_attempts: number;
  dictation_best: number | null;
  dictation_last: number | null;
  last_input: string | null;
  in_error_book: boolean;
}

export interface SentenceErrorRow extends SentenceRow {
  material_id: number;
  material_title: string;
  dictated_at: Date | string | null;
  dictated_date: string | null;
}

export interface MaterialRow {
  id: number;
  source_type: ListeningSource;
  title: string;
  book_id: string | null;
  chapter_id: string | null;
  book_title: string | null;
  sentence_count: number;
  word_count: number;
  last_studied_at: Date | string | null;
  created_at: Date | string;
  rated: number;
  understood: number;
  fuzzy: number;
  lost: number;
  dictated: number;
  average_accuracy: number | null;
}

/** TIMESTAMPTZ：pg 返回 Date，测试里的模拟行直接给 ISO 字符串。 */
function isoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

export function toListeningSentence(row: SentenceRow): ListeningSentence {
  return {
    id: row.id,
    ordinal: row.ordinal,
    textEn: row.text_en,
    textZh: row.text_zh,
    ...(row.paragraph_key ? { paragraphKey: row.paragraph_key } : {}),
    ...(row.rating ? { rating: row.rating } : {}),
    dictationAttempts: row.dictation_attempts,
    ...(row.dictation_best === null ? {} : { dictationBest: row.dictation_best }),
    ...(row.dictation_last === null ? {} : { dictationLast: row.dictation_last }),
    ...(row.last_input ? { lastInput: row.last_input } : {}),
    inErrorBook: row.in_error_book,
  };
}

export function toSentenceErrorItem(row: SentenceErrorRow): SentenceErrorItem {
  return {
    ...toListeningSentence(row),
    materialId: row.material_id,
    materialTitle: row.material_title,
    ...(row.dictated_at ? { dictatedAt: isoTimestamp(row.dictated_at) } : {}),
    ...(row.dictated_date ? { dictatedDate: row.dictated_date } : {}),
  };
}

function toProgress(row: MaterialRow): ListeningProgress {
  return {
    rated: row.rated,
    understood: row.understood,
    fuzzy: row.fuzzy,
    lost: row.lost,
    dictated: row.dictated,
    ...(row.average_accuracy === null ? {} : { averageAccuracy: row.average_accuracy }),
  };
}

export function toMaterialSummary(row: MaterialRow): ListeningMaterialSummary {
  return {
    id: row.id,
    sourceType: row.source_type,
    title: row.title,
    ...(row.book_id ? { bookId: row.book_id } : {}),
    ...(row.chapter_id ? { chapterId: row.chapter_id } : {}),
    ...(row.book_title ? { bookTitle: row.book_title } : {}),
    sentenceCount: row.sentence_count,
    wordCount: row.word_count,
    ...(row.last_studied_at ? { lastStudiedAt: isoTimestamp(row.last_studied_at) } : {}),
    createdAt: isoTimestamp(row.created_at),
    progress: toProgress(row),
  };
}
