/**
 * Which plan tasks occur on a day and which of them are ticked off — the client-side mirror of
 * the server rule (SPEC 6.16), applied to the `PlanRange` of the visible weeks.
 */
import type { PlanCompletion, PlanRange, PlanTask } from 'src/models/practice-plan';

type OccurrenceFields = Pick<PlanTask, 'repeatRule' | 'startDate' | 'endDate' | 'isTemplate'>;

export interface DaySummary {
  /** Tasks occurring on the day. */
  total: number;
  /** Those of them that are ticked off for the day. */
  done: number;
}

export interface PlanDayTask {
  task: PlanTask;
  completed: boolean;
  /** Vocabulary task whose chapters were all practised that day, not ticked off yet. */
  hinted: boolean;
}

/**
 * `once`: only on the start date; `daily`: from the start date to the end date, both included
 * (open-ended without an end date). Templates never occur. `YYYY-MM-DD` strings compare as dates.
 */
export function occursOn(task: OccurrenceFields, date: string): boolean {
  if (task.isTemplate) return false;
  if (task.repeatRule === 'once') return date === task.startDate;
  return task.startDate <= date && (task.endDate === undefined || date <= task.endDate);
}

export function tasksOn<T extends OccurrenceFields>(tasks: readonly T[], date: string): T[] {
  return tasks.filter((task) => occursOn(task, date));
}

function completionKey(taskId: number, date: string): string {
  return `${taskId}@${date}`;
}

/** Lookup set of `(task, date)` pairs; duplicates collapse. */
function completionKeys(entries: readonly PlanCompletion[]): Set<string> {
  return new Set(entries.map((entry) => completionKey(entry.taskId, entry.date)));
}

/** Per day of `dates`: the tasks occurring that day and how many of them are done. */
export function summarizeDays(range: PlanRange, dates: readonly string[]): Map<string, DaySummary> {
  const done = completionKeys(range.completions);
  return new Map(
    dates.map((date) => {
      const tasks = tasksOn(range.tasks, date);
      const finished = tasks.filter((task) => done.has(completionKey(task.id, date)));
      return [date, { total: tasks.length, done: finished.length }];
    }),
  );
}

/** The tasks of one day in the server's order, with their check-in and "done today" hint. */
export function dayTasks(range: PlanRange, date: string): PlanDayTask[] {
  const done = completionKeys(range.completions);
  const hints = completionKeys(range.doneHints);
  return tasksOn(range.tasks, date).map((task) => {
    const key = completionKey(task.id, date);
    const completed = done.has(key);
    return { task, completed, hinted: !completed && hints.has(key) };
  });
}
