/**
 * 学习计划用到的全部 SQL，参数一律走占位符。日期参数都是客户端本地日字符串；需要的日运算
 * 在 SQL 里做（`$2::date - 1`），从不用 now() 推算“今天”。
 */
import { REGULAR_CHAPTER_SESSION } from '../sessions/session-queries';
import { TASK_COLUMNS } from './plan-task-row';

/** 任务在 date 当天或之后还会出现（模板由调用方另行排除）。 */
function occursFrom(date: string): string {
  return `CASE repeat_rule WHEN 'once' THEN start_date >= ${date}
              ELSE (end_date IS NULL OR end_date >= ${date}) END`;
}

/** 别名 s 的会话是一次完成的常规章节练习（与会话服务共用同一条规则，SPEC 6.8）。 */
const COMPLETED_REGULAR_SESSION = `${REGULAR_CHAPTER_SESSION} AND s.is_completed`;

/** 第 $1 本词书由生成器写入、而且不是模板的任务。 */
const GENERATED_TASKS_OF_BOOK = `plan_id IS NOT NULL AND NOT is_template
       AND resource @> jsonb_build_object('bookId', $1::bigint)`;

/** $1 from、$2 to：范围内可能出现的非模板任务。 */
export const RANGE_TASKS_SQL = `
SELECT ${TASK_COLUMNS}
  FROM study_plan_tasks
 WHERE NOT is_template AND start_date <= $2::date
   AND ${occursFrom('$1::date')}
 ORDER BY start_date, id`;

/** $1 任务 id 数组、$2 from、$3 to：这些任务在范围内的打卡。 */
export const RANGE_COMPLETIONS_SQL = `
SELECT task_id, local_date
  FROM study_plan_completions
 WHERE task_id = ANY($1::bigint[]) AND local_date BETWEEN $2::date AND $3::date
 ORDER BY local_date, task_id`;

/**
 * “当天已完成”提示。$1 / $2 / $3 是等长的 (任务 id, 词书 id, 章节位置) 数组，$4 from、$5 to。
 * 章节位置经 word_book_chapters 解析成这本书现在的章节；某一天任务的每一章都有一次完成的常规练习，
 * 才得到一对 (任务, 日期)。
 */
export const DONE_HINTS_SQL = `
WITH task_chapters AS (
  SELECT DISTINCT task_id, book_id, position
    FROM unnest($1::bigint[], $2::bigint[], $3::bigint[]) AS t(task_id, book_id, position)
), needed AS (
  SELECT task_id, count(*) AS chapters FROM task_chapters GROUP BY task_id
), done AS (
  SELECT tc.task_id, s.local_date, count(DISTINCT tc.position) AS chapters
    FROM task_chapters tc
    JOIN word_book_chapters ch ON ch.book_id = tc.book_id AND ch.position = tc.position
    JOIN practice_sessions s ON s.chapter_id = ch.id
   WHERE s.local_date BETWEEN $4::date AND $5::date
     AND ${COMPLETED_REGULAR_SESSION}
   GROUP BY tc.task_id, s.local_date
)
SELECT done.task_id, done.local_date
  FROM done JOIN needed USING (task_id)
 WHERE done.chapters = needed.chapters
 ORDER BY done.local_date, done.task_id`;

export const TEMPLATES_SQL = `
SELECT ${TASK_COLUMNS} FROM study_plan_tasks WHERE is_template ORDER BY id`;

export const TASK_SQL = `
SELECT ${TASK_COLUMNS} FROM study_plan_tasks WHERE id = $1`;

export const INSERT_TASK_SQL = `
INSERT INTO study_plan_tasks
       (title, task_type, start_date, end_date, repeat_rule, resource, note, is_template)
VALUES ($1, $2, $3::date, $4::date, $5, $6::jsonb, $7, $8)
RETURNING ${TASK_COLUMNS}`;

/** 整体替换；plan_id 不变（改过的生成任务仍属于原计划，撤销时一并删除）。 */
export const UPDATE_TASK_SQL = `
UPDATE study_plan_tasks
   SET title = $2, task_type = $3, start_date = $4::date, end_date = $5::date,
       repeat_rule = $6, resource = $7::jsonb, note = $8, is_template = $9, updated_at = now()
 WHERE id = $1
RETURNING ${TASK_COLUMNS}`;

export const DELETE_TASK_SQL = 'DELETE FROM study_plan_tasks WHERE id = $1';

/** 重复打卡不报错，保留第一次的 completed_at。 */
export const INSERT_COMPLETION_SQL = `
INSERT INTO study_plan_completions (task_id, local_date) VALUES ($1, $2::date)
ON CONFLICT (task_id, local_date) DO NOTHING`;

export const DELETE_COMPLETION_SQL =
  'DELETE FROM study_plan_completions WHERE task_id = $1 AND local_date = $2::date';

export const DELETE_GENERATED_PLAN_SQL = 'DELETE FROM study_plan_tasks WHERE plan_id = $1';

/** 同一本词书的生成串行执行（连点两次“生成”不会写出两份计划）。 */
export const LOCK_BOOK_PLAN_SQL = `SELECT pg_advisory_xact_lock(hashtext('practice-plan:' || $1::text))`;

export const BOOK_EXISTS_SQL = 'SELECT id FROM word_books WHERE id = $1';

/** 第 $1 本词书的各章（按位置）以及它有没有完成过常规练习。 */
export const BOOK_CHAPTERS_SQL = `
SELECT ch.position,
       EXISTS (SELECT 1 FROM practice_sessions s
                WHERE s.chapter_id = ch.id AND ${COMPLETED_REGULAR_SESSION}) AS completed
  FROM word_book_chapters ch
 WHERE ch.book_id = $1
 ORDER BY ch.position`;

/** $1 词书、$2 开始日：这本书已有的生成任务里，开始日当天或之后还会出现的条数。 */
export const PLAN_CONFLICTS_SQL = `
SELECT count(*)::int AS tasks
  FROM study_plan_tasks
 WHERE ${GENERATED_TASKS_OF_BOOK}
   AND ${occursFrom('$2::date')}`;

/** replace：删掉开始日当天或之后才开始的旧生成任务…… */
export const DELETE_REPLACED_TASKS_SQL = `
DELETE FROM study_plan_tasks
 WHERE ${GENERATED_TASKS_OF_BOOK} AND start_date >= $2::date`;

/** ……更早开始、开始日还在进行的每日任务截止到开始日前一天，过去的打卡保留。 */
export const END_REPLACED_DAILY_TASKS_SQL = `
UPDATE study_plan_tasks
   SET end_date = $2::date - 1, updated_at = now()
 WHERE ${GENERATED_TASKS_OF_BOOK} AND repeat_rule = 'daily' AND start_date < $2::date
   AND (end_date IS NULL OR end_date >= $2::date)`;

/** $1 planId；$2 … $6 是等长的标题、类型、日期、重复规则、resource（JSON 文本）数组。 */
export const INSERT_GENERATED_TASKS_SQL = `
WITH inserted AS (
  INSERT INTO study_plan_tasks (title, task_type, start_date, repeat_rule, resource, plan_id)
  SELECT u.title, u.task_type, u.start_date, u.repeat_rule, u.resource::jsonb, $1::text
    FROM unnest($2::text[], $3::text[], $4::date[], $5::text[], $6::text[])
         AS u(title, task_type, start_date, repeat_rule, resource)
  RETURNING ${TASK_COLUMNS}
)
SELECT ${TASK_COLUMNS} FROM inserted ORDER BY start_date, id`;
