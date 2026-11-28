/**
 * 学习计划接口的入参校验与规整；失败一律 HttpError(400, 'validation_failed')（消息只进日志）。
 */
import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import type {
  PlanRepeatRule,
  PlanTask,
  PlanTaskResource,
  PlanTaskType,
} from '../../../src/models/practice-plan';
import { daysBetween } from '../../../src/utils/practice-dates';
import {
  HttpError,
  intInRange,
  localDateParam,
  optionalString,
  requiredString,
} from '../../http-helpers';
import { MAX_CHAPTER_POSITIONS, type PlanPace } from './plan-rules';

const TASK_TYPES: readonly PlanTaskType[] = [
  'vocabulary',
  'review',
  'listening',
  'typing',
  'custom',
];
const REPEAT_RULES: readonly PlanRepeatRule[] = ['once', 'daily'];
/** 生成器 chaptersPerDay 的取值范围（API.md §2 Study plan）。 */
const CHAPTERS_PER_DAY = { min: 1, max: 20 };
const PLAN_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 写库用的任务字段：PlanTask 去掉 id 和 planId，省略的可选字段已补上默认值。 */
export type PlanTaskValues = Omit<PlanTask, 'id' | 'planId'>;

export interface PlanGenerateValues {
  bookId: number;
  startDate: string;
  pace: PlanPace;
  fromChapterPosition?: number;
  title: string;
  reviewTitle?: string;
  replace: boolean;
}

function invalid(message: string): HttpError {
  return new HttpError(400, 'validation_failed', message);
}

function isMissing(value: unknown): value is null | undefined {
  return value === undefined || value === null;
}

function positiveInt(value: unknown, field: string): number {
  return intInRange(value, field, 1, Number.MAX_SAFE_INTEGER);
}

function optionalPositiveInt(value: unknown, field: string): number | undefined {
  return isMissing(value) ? undefined : positiveInt(value, field);
}

function optionalBoolean(value: unknown, field: string): boolean | undefined {
  if (isMissing(value)) return undefined;
  if (typeof value !== 'boolean') throw invalid(`${field} 必须是布尔值`);
  return value;
}

function oneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  const match = allowed.find((item) => item === value);
  if (match === undefined) throw invalid(`${field} 的取值不合法`);
  return match;
}

function planTitle(value: unknown, field: string): string {
  return requiredString(value, field, PRACTICE_LIMITS.planTitleLength);
}

/** 章节位置：正整数数组，最多 MAX_CHAPTER_POSITIONS 项；去重并保持原顺序，空数组视同没给。 */
function chapterPositions(value: unknown): number[] | undefined {
  if (isMissing(value)) return undefined;
  if (!Array.isArray(value)) throw invalid('resource.chapterPositions 必须是数组');
  if (value.length > MAX_CHAPTER_POSITIONS) {
    throw invalid(`resource.chapterPositions 不能超过 ${MAX_CHAPTER_POSITIONS} 项`);
  }
  const positions = value.map((item) => positiveInt(item, 'resource.chapterPositions'));
  return positions.length > 0 ? [...new Set(positions)] : undefined;
}

/** resource 只保留 bookId / chapterPositions / materialId；给了章节位置就必须给 bookId。 */
export function parseResource(value: unknown): PlanTaskResource {
  if (isMissing(value)) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw invalid('resource 必须是对象');
  const record = value as Record<string, unknown>;
  const bookId = optionalPositiveInt(record.bookId, 'resource.bookId');
  const positions = chapterPositions(record.chapterPositions);
  const materialId = optionalPositiveInt(record.materialId, 'resource.materialId');
  if (positions && bookId === undefined) {
    throw invalid('resource.chapterPositions 需要同时给出 resource.bookId');
  }
  return {
    ...(bookId === undefined ? {} : { bookId }),
    ...(positions ? { chapterPositions: positions } : {}),
    ...(materialId === undefined ? {} : { materialId }),
  };
}

/** endDate 只对 daily 有意义：once 任务给了也不保存；daily 的 endDate 不能早于 startDate。 */
function endDateFor(
  value: unknown,
  startDate: string,
  repeatRule: PlanRepeatRule,
): string | undefined {
  if (isMissing(value)) return undefined;
  const endDate = localDateParam(value, 'endDate');
  if (repeatRule === 'once') return undefined;
  if (endDate < startDate) throw invalid('endDate 不能早于 startDate');
  return endDate;
}

/** POST / PUT /plan/tasks 的 PlanTaskInput（PUT 是整体替换，省略的可选字段回到默认值）。 */
export function parseTaskInput(body: Record<string, unknown>): PlanTaskValues {
  const startDate = localDateParam(body.startDate, 'startDate');
  const repeatRule = oneOf(body.repeatRule, 'repeatRule', REPEAT_RULES);
  const endDate = endDateFor(body.endDate, startDate, repeatRule);
  return {
    title: planTitle(body.title, 'title'),
    taskType: oneOf(body.taskType, 'taskType', TASK_TYPES),
    startDate,
    ...(endDate === undefined ? {} : { endDate }),
    repeatRule,
    resource: parseResource(body.resource),
    note: optionalString(body.note, 'note', PRACTICE_LIMITS.planNoteLength) ?? '',
    isTemplate: optionalBoolean(body.isTemplate, 'isTemplate') ?? false,
  };
}

/** GET /plan/tasks 的 ?from=&to=：严格日期，from ≤ to，含两端最多 planRangeDays 天。 */
export function parseRange(url: URL): { from: string; to: string } {
  const from = localDateParam(url.searchParams.get('from'), 'from');
  const to = localDateParam(url.searchParams.get('to'), 'to');
  const days = daysBetween(from, to) + 1;
  if (days < 1) throw invalid('from 不能晚于 to');
  if (days > PRACTICE_LIMITS.planRangeDays) {
    throw invalid(`日期范围不能超过 ${PRACTICE_LIMITS.planRangeDays} 天`);
  }
  return { from, to };
}

/** PUT /plan/tasks/:id/completion 的 `{ date, completed }`。 */
export function parseCompletionInput(body: Record<string, unknown>): {
  date: string;
  completed: boolean;
} {
  const completed = optionalBoolean(body.completed, 'completed');
  if (completed === undefined) throw invalid('completed 必须是布尔值');
  return { date: localDateParam(body.date, 'date'), completed };
}

/** chaptersPerDay 与 targetDate 必须且只能给一个；targetDate 必须晚于 startDate。 */
function parsePace(body: Record<string, unknown>, startDate: string): PlanPace {
  const byCount = !isMissing(body.chaptersPerDay);
  if (byCount === !isMissing(body.targetDate)) {
    throw invalid('chaptersPerDay 和 targetDate 必须且只能给一个');
  }
  if (byCount) {
    const { min, max } = CHAPTERS_PER_DAY;
    return { chaptersPerDay: intInRange(body.chaptersPerDay, 'chaptersPerDay', min, max) };
  }
  const targetDate = localDateParam(body.targetDate, 'targetDate');
  if (targetDate <= startDate) throw invalid('targetDate 必须晚于 startDate');
  return { targetDate };
}

/** POST /plan/generate 的 PlanGenerateInput；给了 reviewTitle 就必须是 1–60 个字符。 */
export function parseGenerateInput(body: Record<string, unknown>): PlanGenerateValues {
  const startDate = localDateParam(body.startDate, 'startDate');
  const fromChapterPosition = optionalPositiveInt(body.fromChapterPosition, 'fromChapterPosition');
  const reviewTitle = isMissing(body.reviewTitle)
    ? undefined
    : planTitle(body.reviewTitle, 'reviewTitle');
  return {
    bookId: positiveInt(body.bookId, 'bookId'),
    startDate,
    pace: parsePace(body, startDate),
    ...(fromChapterPosition === undefined ? {} : { fromChapterPosition }),
    title: planTitle(body.title, 'title'),
    ...(reviewTitle === undefined ? {} : { reviewTitle }),
    replace: optionalBoolean(body.replace, 'replace') ?? false,
  };
}

/** DELETE /plan/generated/:planId：生成器写入的是 randomUUID()（小写）。 */
export function parsePlanId(value: unknown): string {
  if (typeof value !== 'string' || !PLAN_ID_PATTERN.test(value)) {
    throw invalid('planId 必须是 UUID');
  }
  return value.toLowerCase();
}
