/**
 * 词汇量测试用到的全部 SQL。参数一律走占位符；各段大小、段数、每段名额由调用方从
 * vocab-test-questions.ts 的常量传入，数字只在那里写一次。
 */
import { RELIABLE_ENTRY_SQL } from '../../dictionary-service';

/** 一次测试的元数据列（不含体积大的 questions），与 VocabTestRow 对应。 */
const VOCAB_TEST_COLUMNS =
  'id, kind, local_date, started_at, finished_at, question_count, correct_count, estimated_size, bands';

/**
 * 测试人群：单个全小写单词、可靠词条、有中文释义、frequency 名次 1 … $2、不是别的词的屈折形
 * （exchange 里没有指向**别的**词头的 `0:<词元>`；`run` 的 `0:run` 指向自己，保留）。
 * `0:` 条件写成标量表达式：每项两侧补 `/`，删掉 `/0:<词头>/`（不分大小写）后不能再剩 `/0:x`。
 * 不用 NOT EXISTS 子查询，是因为相关子查询会让这次全表扫描无法并行（实测约 250 ms 对 95 ms）。
 * 段号 = (名次 − 1) / $1 + 1；每段随机排出名次 pick，取前 $3 个。
 * 一条集合语句；按 (段号, pick) 排序，调用方据此取每段前几个可用的词出题，再按注入的随机源洗牌。
 */
export const SAMPLE_VOCAB_WORDS_SQL = `
WITH population AS (
  SELECT e.id, e.headword, e.definition_zh,
         ((e.raw_data->>'frequency')::int - 1) / $1 + 1 AS band
    FROM dictionary_entries e
   WHERE e.headword ~ '^[a-z]+$'
     AND e.definition_zh ~ '[^[:space:]]'
     AND replace('/' || replace(lower(COALESCE(e.exchange->>'raw', '')), '/', '//') || '/',
                 '/0:' || e.normalized_headword || '/', '/') !~ '/0:[^/]'
     AND (e.raw_data->>'frequency')::int BETWEEN 1 AND $2
     AND ${RELIABLE_ENTRY_SQL}
), sampled AS (
  SELECT id, headword, definition_zh, band,
         row_number() OVER (PARTITION BY band ORDER BY random()) AS pick
    FROM population
)
SELECT id::text AS id, headword, definition_zh, band
  FROM sampled
 WHERE pick <= $3
 ORDER BY band, pick`;

export const INSERT_VOCAB_TEST_SQL = `
INSERT INTO vocab_tests (kind, local_date, question_count, questions)
VALUES ($1, $2, $3, $4::jsonb)
RETURNING ${VOCAB_TEST_COLUMNS}`;

export const SELECT_VOCAB_TEST_SQL = `
SELECT ${VOCAB_TEST_COLUMNS}, questions
  FROM vocab_tests
 WHERE id = $1`;

/** 交卷先锁行：并发的两次交卷只有一次能通过“尚未交卷”的检查。 */
export const LOCK_VOCAB_TEST_SQL = `
SELECT finished_at IS NOT NULL AS finished, questions
  FROM vocab_tests
 WHERE id = $1
   FOR UPDATE`;

export const FINISH_VOCAB_TEST_SQL = `
UPDATE vocab_tests
   SET finished_at = now(), correct_count = $2, estimated_size = $3, bands = $4::jsonb
 WHERE id = $1
RETURNING ${VOCAB_TEST_COLUMNS}`;

export const LIST_FINISHED_VOCAB_TESTS_SQL = `
SELECT ${VOCAB_TEST_COLUMNS}
  FROM vocab_tests
 WHERE finished_at IS NOT NULL AND ($2::text IS NULL OR kind = $2)
 ORDER BY finished_at DESC, id DESC
 LIMIT $1`;

export const LIST_UNFINISHED_VOCAB_TESTS_SQL = `
SELECT ${VOCAB_TEST_COLUMNS}
  FROM vocab_tests
 WHERE finished_at IS NULL AND ($2::text IS NULL OR kind = $2)
 ORDER BY started_at DESC, id DESC
 LIMIT $1`;
