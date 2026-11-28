/**
 * POST /plan/generate：给一本词书按章节排出每天一个 once 任务（可选再加一个不设结束日的每日复习任务），
 * 这一批任务共用一个 planId。一次生成是一个事务：加锁、查书和章节、处理已有计划、集合插入。
 */
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { PlanGenerateResult, PlanTask } from '../../../src/models/practice-plan';
import { withTransaction } from '../../database';
import { HttpError } from '../../http-helpers';
import type { PlanGenerateValues } from './plan-input';
import {
  dailyChapterCount,
  plannedPositions,
  scheduleChapters,
  type ChapterProgress,
} from './plan-rules';
import {
  BOOK_CHAPTERS_SQL,
  BOOK_EXISTS_SQL,
  DELETE_REPLACED_TASKS_SQL,
  END_REPLACED_DAILY_TASKS_SQL,
  INSERT_GENERATED_TASKS_SQL,
  LOCK_BOOK_PLAN_SQL,
  PLAN_CONFLICTS_SQL,
} from './plan-sql';
import { toPlanTask, type PlanTaskRow } from './plan-task-row';

/** 一条待插入的生成任务，resource 已序列化成 JSON 文本。 */
type GeneratedTask = Pick<PlanTask, 'title' | 'taskType' | 'startDate' | 'repeatRule'> & {
  resource: string;
};

async function loadChapters(client: PoolClient, bookId: number): Promise<ChapterProgress[]> {
  const book = await client.query(BOOK_EXISTS_SQL, [bookId]);
  if (book.rows.length === 0) throw new HttpError(404, 'book_not_found', `词书 ${bookId} 不存在`);
  const { rows } = await client.query<ChapterProgress>(BOOK_CHAPTERS_SQL, [bookId]);
  return rows;
}

/**
 * 每天一个词汇任务（标题都用客户端给的 title，章节范围由界面按 resource 渲染）；有 reviewTitle 时
 * 再加一个从开始日起的每日复习任务，它也带 bookId，这样 plan_exists / replace 能认出它属于这本书的计划。
 */
function generatedTasks(
  chapters: readonly ChapterProgress[],
  input: PlanGenerateValues,
): GeneratedTask[] {
  const positions = plannedPositions(chapters, input.fromChapterPosition);
  const perDay = dailyChapterCount(input.pace, positions.length, input.startDate);
  const tasks = scheduleChapters(positions, input.startDate, perDay).map(
    (day): GeneratedTask => ({
      title: input.title,
      taskType: 'vocabulary',
      startDate: day.date,
      repeatRule: 'once',
      resource: JSON.stringify({ bookId: input.bookId, chapterPositions: day.chapterPositions }),
    }),
  );
  if (input.reviewTitle !== undefined) {
    tasks.push({
      title: input.reviewTitle,
      taskType: 'review',
      startDate: input.startDate,
      repeatRule: 'daily',
      resource: JSON.stringify({ bookId: input.bookId }),
    });
  }
  return tasks;
}

/** 这本书已有的生成任务在开始日当天或之后还会出现：没有 replace 就 409，有就先删除 / 截止旧任务。 */
async function clearExistingPlan(client: PoolClient, input: PlanGenerateValues): Promise<void> {
  const params = [input.bookId, input.startDate];
  const { rows } = await client.query<{ tasks: number }>(PLAN_CONFLICTS_SQL, params);
  if (!rows[0]?.tasks) return;
  if (!input.replace) {
    throw new HttpError(
      409,
      'plan_exists',
      `词书 ${input.bookId} 从 ${input.startDate} 起已有生成的计划`,
    );
  }
  await client.query(DELETE_REPLACED_TASKS_SQL, params);
  await client.query(END_REPLACED_DAILY_TASKS_SQL, params);
}

async function insertTasks(
  client: PoolClient,
  planId: string,
  tasks: readonly GeneratedTask[],
): Promise<PlanTask[]> {
  const { rows } = await client.query<PlanTaskRow>(INSERT_GENERATED_TASKS_SQL, [
    planId,
    tasks.map((task) => task.title),
    tasks.map((task) => task.taskType),
    tasks.map((task) => task.startDate),
    tasks.map((task) => task.repeatRule),
    tasks.map((task) => task.resource),
  ]);
  return rows.map(toPlanTask);
}

export function generatePlan(input: PlanGenerateValues): Promise<PlanGenerateResult> {
  return withTransaction(async (client) => {
    await client.query(LOCK_BOOK_PLAN_SQL, [input.bookId]);
    const tasks = generatedTasks(await loadChapters(client, input.bookId), input);
    await clearExistingPlan(client, input);
    const planId = randomUUID();
    return { planId, tasks: await insertTasks(client, planId, tasks) };
  });
}
