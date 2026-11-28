/** Shapes shared by the parts of the study-plan view. */
import type { PlanTask, PlanTaskType } from 'src/models/practice-plan';
import type { PlanDayTask } from 'src/services/practice/plan/plan-occurrence';

/** What is going on with one task row: a request in flight, or the error of the last one. */
export interface PlanRowState {
  busy: boolean;
  error: unknown;
}

/** A task of the selected day, ready to render. */
export interface PlanTaskItem extends PlanDayTask, PlanRowState {
  /** Type and linked word book / chapters or material, e.g. "Vocabulary · IELTS · Chapter 3". */
  description: string;
}

/** A template ("common task"), ready to render. */
export interface PlanTemplateItem extends PlanRowState {
  task: PlanTask;
  description: string;
}

/** What the buttons and the menu of a task row ask for. */
export type PlanRowAction = 'start' | 'edit' | 'saveTemplate' | 'remove' | 'removePlan';

/** What the task dialog was opened for. */
export type PlanTaskDraft =
  | { mode: 'add'; date: string }
  | { mode: 'edit'; task: PlanTask }
  | { mode: 'fromTemplate'; task: PlanTask; date: string };

export const PLAN_TASK_ICONS: Record<PlanTaskType, string> = {
  vocabulary: 'pi pi-book',
  review: 'pi pi-history',
  listening: 'pi pi-headphones',
  typing: 'pi pi-desktop',
  custom: 'pi pi-check-square',
};
