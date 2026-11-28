/**
 * GET /plan/tasks：日期范围内可能出现的任务、打卡，以及词汇任务的“当天已完成”提示。
 */
import type { PlanCompletion, PlanRange, PlanTask } from '../../../src/models/practice-plan';
import { getPool } from '../../database';
import { occursOn } from './plan-rules';
import { DONE_HINTS_SQL, RANGE_COMPLETIONS_SQL, RANGE_TASKS_SQL } from './plan-sql';
import { toPlanTask, type PlanTaskRow } from './plan-task-row';

interface TaskDateRow {
  task_id: string | number;
  local_date: string;
}

type HintColumns = [taskIds: number[], bookIds: number[], positions: number[]];

/** 只留下任务在那一天确实出现的 (任务, 日期)：改过日期的任务留下的旧打卡不会显示在别的日子上。 */
function occurring(
  rows: readonly TaskDateRow[],
  tasks: ReadonlyMap<number, PlanTask>,
): PlanCompletion[] {
  return rows.flatMap((row) => {
    const taskId = Number(row.task_id);
    const task = tasks.get(taskId);
    return task && occursOn(task, row.local_date) ? [{ taskId, date: row.local_date }] : [];
  });
}

/** 有词书和章节位置的词汇任务，展开成 (任务 id, 词书 id, 章节位置) 三个等长数组。 */
function hintColumns(tasks: readonly PlanTask[]): HintColumns {
  const columns: HintColumns = [[], [], []];
  for (const task of tasks) {
    const { bookId, chapterPositions = [] } = task.resource;
    if (task.taskType !== 'vocabulary' || bookId === undefined) continue;
    for (const position of chapterPositions) {
      columns[0].push(task.id);
      columns[1].push(bookId);
      columns[2].push(position);
    }
  }
  return columns;
}

async function taskDates(sql: string, params: unknown[]): Promise<TaskDateRow[]> {
  const { rows } = await getPool().query<TaskDateRow>(sql, params);
  return rows;
}

function doneHintRows(
  tasks: readonly PlanTask[],
  from: string,
  to: string,
): Promise<TaskDateRow[]> {
  const columns = hintColumns(tasks);
  if (columns[0].length === 0) return Promise.resolve([]);
  return taskDates(DONE_HINTS_SQL, [...columns, from, to]);
}

export async function loadPlanRange(from: string, to: string): Promise<PlanRange> {
  const { rows } = await getPool().query<PlanTaskRow>(RANGE_TASKS_SQL, [from, to]);
  const tasks = rows.map(toPlanTask);
  if (tasks.length === 0) return { tasks, completions: [], doneHints: [] };
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const [completionRows, hintRows] = await Promise.all([
    taskDates(RANGE_COMPLETIONS_SQL, [[...byId.keys()], from, to]),
    doneHintRows(tasks, from, to),
  ]);
  return {
    tasks,
    completions: occurring(completionRows, byId),
    doneHints: occurring(hintRows, byId),
  };
}
