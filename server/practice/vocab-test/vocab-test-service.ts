/**
 * 词汇量测试（SPEC 6.15）：抽样出题、按 id 读取、交卷判分、历史列表。
 * 题目和答案只存在服务端（vocab_tests.questions），返回给客户端的题目不带答案。
 */
import type {
  VocabTest,
  VocabTestAnswer,
  VocabTestResult,
  VocabTestRun,
} from '../../../src/models/practice-plan';
import { getPool, withTransaction } from '../../database';
import { HttpError } from '../../http-helpers';
import type { VocabTestListQuery, VocabTestStartInput } from './vocab-test-input';
import {
  VOCAB_TEST_BAND_COUNT,
  VOCAB_TEST_BAND_SIZE,
  VOCAB_TEST_SAMPLE_PER_BAND,
  buildVocabTestQuestions,
  splitSample,
  type RandomSource,
  type VocabTestSampleRow,
} from './vocab-test-questions';
import {
  parseStoredQuestions,
  publicQuestions,
  toVocabTest,
  type VocabTestRow,
} from './vocab-test-records';
import { scoreVocabTest } from './vocab-test-scoring';
import {
  FINISH_VOCAB_TEST_SQL,
  INSERT_VOCAB_TEST_SQL,
  LIST_FINISHED_VOCAB_TESTS_SQL,
  LIST_UNFINISHED_VOCAB_TESTS_SQL,
  LOCK_VOCAB_TEST_SQL,
  SAMPLE_VOCAB_WORDS_SQL,
  SELECT_VOCAB_TEST_SQL,
} from './vocab-test-sql';

/** 取第一行；没有就是测试不存在。 */
function requireTest<T>(rows: readonly T[]): T {
  const row = rows[0];
  if (row === undefined) throw new HttpError(404, 'test_not_found', '词汇量测试不存在');
  return row;
}

/** 抽样出题并保存；词典里没有可用的词 → 409 dictionary_empty。 */
export async function startVocabTest(
  input: VocabTestStartInput,
  random: RandomSource = Math.random,
): Promise<VocabTestRun> {
  const sample = await getPool().query<VocabTestSampleRow>(SAMPLE_VOCAB_WORDS_SQL, [
    VOCAB_TEST_BAND_SIZE,
    VOCAB_TEST_BAND_SIZE * VOCAB_TEST_BAND_COUNT,
    VOCAB_TEST_SAMPLE_PER_BAND,
  ]);
  const { words, pool } = splitSample(sample.rows);
  const questions = buildVocabTestQuestions(words, pool, random);
  if (questions.length === 0) {
    throw new HttpError(409, 'dictionary_empty', '词典里没有可用于词汇量测试的单词');
  }
  const inserted = await getPool().query<VocabTestRow>(INSERT_VOCAB_TEST_SQL, [
    input.kind,
    input.localDate,
    questions.length,
    JSON.stringify(questions),
  ]);
  const row = inserted.rows[0];
  if (!row) throw new Error('新建的词汇量测试没有返回记录');
  return { test: toVocabTest(row), questions: publicQuestions(questions) };
}

/** 读取一次测试；已交卷的测试不再返回题目。 */
export async function getVocabTestRun(id: number): Promise<VocabTestRun> {
  const { rows } = await getPool().query<VocabTestRow & { questions: unknown }>(
    SELECT_VOCAB_TEST_SQL,
    [id],
  );
  const row = requireTest(rows);
  const test = toVocabTest(row);
  const questions = test.finishedAt ? [] : publicQuestions(parseStoredQuestions(row.questions));
  return { test, questions };
}

/** 交卷：锁行 → 判分 → 写入结果；已交卷 → 409 test_already_finished。 */
export async function finishVocabTest(
  id: number,
  answers: readonly VocabTestAnswer[],
): Promise<VocabTestResult> {
  return await withTransaction(async (client) => {
    const locked = await client.query<{ finished: boolean; questions: unknown }>(
      LOCK_VOCAB_TEST_SQL,
      [id],
    );
    const current = requireTest(locked.rows);
    if (current.finished) {
      throw new HttpError(409, 'test_already_finished', '词汇量测试已经交卷');
    }
    const score = scoreVocabTest(parseStoredQuestions(current.questions), answers);
    const updated = await client.query<VocabTestRow>(FINISH_VOCAB_TEST_SQL, [
      id,
      score.correctCount,
      score.estimatedSize,
      JSON.stringify(score.bands),
    ]);
    return { test: toVocabTest(requireTest(updated.rows)), missed: score.missed };
  });
}

/** 默认列出已交卷的测试（交卷时间倒序）；unfinished 时列出未交卷的（开始时间倒序）；可只列一种 kind。 */
export async function listVocabTests(query: VocabTestListQuery): Promise<VocabTest[]> {
  const sql = query.unfinished ? LIST_UNFINISHED_VOCAB_TESTS_SQL : LIST_FINISHED_VOCAB_TESTS_SQL;
  const { rows } = await getPool().query<VocabTestRow>(sql, [query.limit, query.kind]);
  return rows.map(toVocabTest);
}
