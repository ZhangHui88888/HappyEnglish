/**
 * vocab_tests 行与接口类型之间的转换。questions / bands 是自己写进去的 JSONB，读回时仍逐项核对：
 * 坏项丢掉，而不是让整个接口 500。
 */
import type {
  VocabTest,
  VocabTestBand,
  VocabTestKind,
  VocabTestQuestion,
} from '../../../src/models/practice-plan';
import type { StoredVocabQuestion } from './vocab-test-questions';

/** VOCAB_TEST_COLUMNS 选出的一行。 */
export interface VocabTestRow {
  id: string;
  kind: VocabTestKind;
  local_date: string;
  started_at: Date | string;
  finished_at: Date | string | null;
  question_count: number;
  correct_count: number;
  estimated_size: number | null;
  bands: unknown;
}

const isInteger = (value: unknown): value is number => Number.isInteger(value);

function isBand(value: unknown): value is VocabTestBand {
  if (typeof value !== 'object' || value === null) return false;
  const { band, asked, correct } = value as Record<string, unknown>;
  return isInteger(band) && isInteger(asked) && isInteger(correct);
}

function isStoredQuestion(value: unknown): value is StoredVocabQuestion {
  if (typeof value !== 'object' || value === null) return false;
  const { id, entryId, headword, band, options, answer } = value as Record<string, unknown>;
  return (
    isInteger(id) &&
    isInteger(entryId) &&
    isInteger(band) &&
    typeof headword === 'string' &&
    Array.isArray(options) &&
    options.every((option) => typeof option === 'string') &&
    isInteger(answer) &&
    answer >= 0 &&
    answer < options.length
  );
}

export function parseStoredQuestions(value: unknown): StoredVocabQuestion[] {
  return Array.isArray(value) ? value.filter(isStoredQuestion) : [];
}

function parseBands(value: unknown): VocabTestBand[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isBand).map(({ band, asked, correct }) => ({ band, asked, correct }));
}

const toIsoTimestamp = (value: Date | string): string => new Date(value).toISOString();

export function toVocabTest(row: VocabTestRow): VocabTest {
  return {
    id: Number(row.id),
    kind: row.kind,
    localDate: row.local_date,
    startedAt: toIsoTimestamp(row.started_at),
    ...(row.finished_at === null ? {} : { finishedAt: toIsoTimestamp(row.finished_at) }),
    questionCount: row.question_count,
    correctCount: row.correct_count,
    ...(row.estimated_size === null ? {} : { estimatedSize: row.estimated_size }),
    bands: parseBands(row.bands),
  };
}

/** 发给客户端的题目：只有题号、单词和选项；答案、词频段和词条 id 留在服务端。 */
export function publicQuestions(questions: readonly StoredVocabQuestion[]): VocabTestQuestion[] {
  return questions.map(({ id, headword, options }) => ({ id, headword, options: [...options] }));
}
