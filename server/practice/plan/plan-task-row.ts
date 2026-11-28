/**
 * study_plan_tasks 的一行 → PlanTask。
 */
import type {
  PlanRepeatRule,
  PlanTask,
  PlanTaskResource,
  PlanTaskType,
} from '../../../src/models/practice-plan';
import { parseResource } from './plan-input';

/** 与 PlanTaskRow 对应的列清单（BIGINT 的 id 由 pg 以字符串返回，DATE 列是 'YYYY-MM-DD'）。 */
export const TASK_COLUMNS =
  'id, title, task_type, start_date, end_date, repeat_rule, resource, note, is_template, plan_id';

export interface PlanTaskRow {
  id: string | number;
  title: string;
  task_type: PlanTaskType;
  start_date: string;
  end_date: string | null;
  repeat_rule: PlanRepeatRule;
  resource: unknown;
  note: string;
  is_template: boolean;
  plan_id: string | null;
}

/** 库里的 resource 只由 parseResource 规整后写入，所以按同一规则读回。 */
function storedResource(value: unknown): PlanTaskResource {
  try {
    return parseResource(value);
  } catch {
    // 只可能是绕过接口写进库里的数据：丢掉读不懂的 resource，任务本身照常返回，不让整个列表 500。
    return {};
  }
}

export function toPlanTask(row: PlanTaskRow): PlanTask {
  return {
    id: Number(row.id),
    title: row.title,
    taskType: row.task_type,
    startDate: row.start_date,
    ...(row.end_date ? { endDate: row.end_date } : {}),
    repeatRule: row.repeat_rule,
    resource: storedResource(row.resource),
    note: row.note,
    isTemplate: row.is_template,
    ...(row.plan_id ? { planId: row.plan_id } : {}),
  };
}
