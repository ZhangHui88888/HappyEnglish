/**
 * 学习计划的纯规则（SPEC 6.16）：任务在哪一天出现，以及生成器的章节排期。
 * 日期都是客户端本地日 'YYYY-MM-DD'；日运算只用 practice-dates 的纯函数，从不读服务器时钟。
 */
import type { PlanTask } from '../../../src/models/practice-plan';
import { addDays, daysBetween } from '../../../src/utils/practice-dates';
import { HttpError } from '../../http-helpers';

/** 一个任务的 resource.chapterPositions 最多几项（生成的任务也不超过它）。 */
export const MAX_CHAPTER_POSITIONS = 500;

/** 生成器的节奏：每天几章，或者在目标日期（含）之前学完。 */
export type PlanPace = { chaptersPerDay: number } | { targetDate: string };

export interface ChapterProgress {
  position: number;
  /** 这一章有没有完成过的常规章节练习（任何一天）。 */
  completed: boolean;
}

interface PlannedDay {
  date: string;
  chapterPositions: number[];
}

/**
 * 任务是否出现在 date 这一天：once 只在开始日；daily 在开始日到结束日之间（含两端，没有结束日就不设上限）；
 * 模板永远不出现。YYYY-MM-DD 的字典序就是日期先后。
 */
export function occursOn(
  task: Pick<PlanTask, 'repeatRule' | 'startDate' | 'endDate' | 'isTemplate'>,
  date: string,
): boolean {
  if (task.isTemplate) return false;
  if (task.repeatRule === 'once') return date === task.startDate;
  return task.startDate <= date && (task.endDate === undefined || date <= task.endDate);
}

/**
 * 生成器要排的章节位置（升序）：从 fromChapterPosition 开始（必须是本书的一章），没给就从第一章
 * 没有完成过常规练习的章节开始，一直排到最后一章；起点之后已经完成的章节照样排进去。
 */
export function plannedPositions(
  chapters: readonly ChapterProgress[],
  fromChapterPosition?: number,
): number[] {
  const ordered = [...chapters].sort((left, right) => left.position - right.position);
  const start = fromChapterPosition ?? ordered.find((chapter) => !chapter.completed)?.position;
  if (start === undefined) {
    throw new HttpError(409, 'no_words_available', '这本词书的章节都已完成，请指定起始章节');
  }
  if (!ordered.some((chapter) => chapter.position === start)) {
    throw new HttpError(404, 'chapter_not_found', `起始章节 ${start} 不属于这本词书`);
  }
  return ordered.filter((chapter) => chapter.position >= start).map((chapter) => chapter.position);
}

/**
 * 每天学几章。目标日期模式：剩余章节 ÷ 天数（开始日和目标日都算一天），向上取整；
 * 目标日期近到一天要排的章节超过 MAX_CHAPTER_POSITIONS 时算校验失败。
 */
export function dailyChapterCount(pace: PlanPace, chapterCount: number, startDate: string): number {
  if ('chaptersPerDay' in pace) return pace.chaptersPerDay;
  const days = daysBetween(startDate, pace.targetDate) + 1;
  const perDay = Math.max(1, Math.ceil(chapterCount / days));
  if (perDay > MAX_CHAPTER_POSITIONS) {
    throw new HttpError(400, 'validation_failed', `目标日期太近：每天要学 ${perDay} 章`);
  }
  return perDay;
}

/** 从 startDate 起每天一组 chaptersPerDay 章，日期逐日递增；最后一天拿剩下的（可能不满一组）。 */
export function scheduleChapters(
  positions: readonly number[],
  startDate: string,
  chaptersPerDay: number,
): PlannedDay[] {
  const size = Math.max(1, Math.trunc(chaptersPerDay));
  const days: PlannedDay[] = [];
  for (let first = 0; first < positions.length; first += size) {
    days.push({
      date: addDays(startDate, days.length),
      chapterPositions: positions.slice(first, first + size),
    });
  }
  return days;
}
