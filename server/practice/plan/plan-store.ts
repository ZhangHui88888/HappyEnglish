/**
 * 计划任务的增删改、模板列表、按天打卡，以及撤销一次生成。
 */
import type { PlanCompletion, PlanTask } from '../../../src/models/practice-plan';
import { getPool } from '../../database';
import { HttpError } from '../../http-helpers';
import type { PlanTaskValues } from './plan-input';
import { occursOn } from './plan-rules';
import {
  DELETE_COMPLETION_SQL,
  DELETE_GENERATED_PLAN_SQL,
  DELETE_TASK_SQL,
  INSERT_COMPLETION_SQL,
  INSERT_TASK_SQL,
  TASK_SQL,
  TEMPLATES_SQL,
  UPDATE_TASK_SQL,
} from './plan-sql';
import { toPlanTask, type PlanTaskRow } from './plan-task-row';

function taskNotFound(): HttpError {
  return new HttpError(404, 'task_not_found', '计划任务不存在');
}

/** 返回一行任务的语句（SELECT / UPDATE / INSERT … RETURNING）；没有行就是任务不存在。 */
async function queryTask(sql: string, params: unknown[]): Promise<PlanTask> {
  const { rows } = await getPool().query<PlanTaskRow>(sql, params);
  const row = rows[0];
  if (!row) throw taskNotFound();
  return toPlanTask(row);
}

/** INSERT_TASK_SQL 的 $1 … $8，也是 UPDATE_TASK_SQL 的 $2 … $9。 */
function taskParams(values: PlanTaskValues): unknown[] {
  return [
    values.title,
    values.taskType,
    values.startDate,
    values.endDate ?? null,
    values.repeatRule,
    JSON.stringify(values.resource),
    values.note,
    values.isTemplate,
  ];
}

export async function listTemplates(): Promise<PlanTask[]> {
  const { rows } = await getPool().query<PlanTaskRow>(TEMPLATES_SQL);
  return rows.map(toPlanTask);
}

export function createTask(values: PlanTaskValues): Promise<PlanTask> {
  return queryTask(INSERT_TASK_SQL, taskParams(values));
}

export function updateTask(id: number, values: PlanTaskValues): Promise<PlanTask> {
  return queryTask(UPDATE_TASK_SQL, [id, ...taskParams(values)]);
}

/** 打卡随任务级联删除。 */
export async function deleteTask(id: number): Promise<void> {
  const result = await getPool().query(DELETE_TASK_SQL, [id]);
  if (!result.rowCount) throw taskNotFound();
}

/**
 * completed = true 记一次打卡（重复打卡无害），任务在那一天必须出现；
 * false 删除打卡（不管那天是否出现，便于清掉改期前留下的旧打卡），返回 null。
 */
export async function setCompletion(
  id: number,
  date: string,
  completed: boolean,
): Promise<PlanCompletion | null> {
  const task = await queryTask(TASK_SQL, [id]);
  if (!completed) {
    await getPool().query(DELETE_COMPLETION_SQL, [id, date]);
    return null;
  }
  if (!occursOn(task, date)) {
    throw new HttpError(400, 'validation_failed', `计划任务 ${id} 在 ${date} 不出现`);
  }
  await getPool().query(INSERT_COMPLETION_SQL, [id, date]);
  return { taskId: task.id, date };
}

/** 撤销一次生成：删掉这个 planId 的全部任务（打卡级联删除）。 */
export async function deleteGeneratedPlan(planId: string): Promise<number> {
  const result = await getPool().query(DELETE_GENERATED_PLAN_SQL, [planId]);
  return result.rowCount ?? 0;
}
