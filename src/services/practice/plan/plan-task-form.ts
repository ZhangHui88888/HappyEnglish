/**
 * Form model of the plan task dialog: validation (SPEC 6.16: title 1–60, note ≤ 300) and the
 * conversion between a form, a stored task and the `PlanTaskInput` the API takes.
 */
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { WordChapterRef } from 'src/models/practice';
import type {
  PlanRepeatRule,
  PlanTask,
  PlanTaskInput,
  PlanTaskResource,
  PlanTaskType,
} from 'src/models/practice-plan';
import { addDays } from 'src/utils/practice-dates';

export const PLAN_TASK_TYPES: readonly PlanTaskType[] = [
  'vocabulary',
  'review',
  'listening',
  'typing',
  'custom',
];

export interface PlanTaskForm {
  title: string;
  taskType: PlanTaskType;
  startDate: string;
  repeatRule: PlanRepeatRule;
  /** `''` = no end date (only daily tasks have one). */
  endDate: string;
  bookId: number | undefined;
  chapters: WordChapterRef[];
  materialId: number | undefined;
  note: string;
}

export type PlanTaskField = 'title' | 'startDate' | 'endDate' | 'resource' | 'note';
export type PlanTaskError =
  | 'titleRequired'
  | 'tooLong'
  | 'dateInvalid'
  | 'endBeforeStart'
  | 'tooManyChapters';
export type PlanTaskErrors = Partial<Record<PlanTaskField, PlanTaskError>>;

const NO_ERRORS: PlanTaskErrors = {};

/** True for a real calendar day written as `YYYY-MM-DD`. */
export function isLocalDate(value: string): boolean {
  try {
    return addDays(value, 0) === value;
  } catch {
    return false;
  }
}

export function blankTaskForm(startDate: string): PlanTaskForm {
  return {
    title: '',
    taskType: 'vocabulary',
    startDate,
    repeatRule: 'once',
    endDate: '',
    bookId: undefined,
    chapters: [],
    materialId: undefined,
    note: '',
  };
}

/** The chapters of `positions` (in that order) that still exist in the book. */
export function chapterRefsAt(
  chapters: readonly WordChapterRef[],
  positions: readonly number[],
): WordChapterRef[] {
  const byPosition = new Map(chapters.map((chapter) => [chapter.position, chapter]));
  return positions.flatMap((position) => {
    const chapter = byPosition.get(position);
    if (!chapter) return [];
    const ref: WordChapterRef = { id: chapter.id, position: chapter.position };
    return chapter.title === undefined ? [ref] : [{ ...ref, title: chapter.title }];
  });
}

/** The form of a stored task or template; `chapters` are its chapter positions resolved to chapters. */
export function taskFormFrom(
  task: PlanTask,
  resolved: { bookId: number | undefined; chapters: WordChapterRef[] },
): PlanTaskForm {
  return {
    title: task.title,
    taskType: task.taskType,
    startDate: task.startDate,
    repeatRule: task.repeatRule,
    endDate: task.endDate ?? '',
    bookId: resolved.bookId,
    chapters: resolved.chapters,
    materialId: task.resource.materialId,
    note: task.note,
  };
}

function titleErrors(title: string): PlanTaskErrors {
  const length = title.trim().length;
  if (length === 0) return { title: 'titleRequired' };
  return length > PRACTICE_LIMITS.planTitleLength ? { title: 'tooLong' } : NO_ERRORS;
}

function dateErrors(form: PlanTaskForm): PlanTaskErrors {
  if (!isLocalDate(form.startDate)) return { startDate: 'dateInvalid' };
  if (form.repeatRule === 'once' || form.endDate === '') return NO_ERRORS;
  if (!isLocalDate(form.endDate)) return { endDate: 'dateInvalid' };
  return form.endDate < form.startDate ? { endDate: 'endBeforeStart' } : NO_ERRORS;
}

/** One error per field; an empty object when the form can be saved. */
export function validateTaskForm(form: PlanTaskForm): PlanTaskErrors {
  const chapterErrors: PlanTaskErrors =
    form.chapters.length > PRACTICE_LIMITS.planChapterPositions
      ? { resource: 'tooManyChapters' }
      : NO_ERRORS;
  const noteErrors: PlanTaskErrors =
    form.note.trim().length > PRACTICE_LIMITS.planNoteLength ? { note: 'tooLong' } : NO_ERRORS;
  return { ...titleErrors(form.title), ...dateErrors(form), ...chapterErrors, ...noteErrors };
}

function vocabularyResource(form: PlanTaskForm): PlanTaskResource {
  if (form.bookId === undefined) return {};
  const positions = [...new Set(form.chapters.map((chapter) => chapter.position))].sort(
    (left, right) => left - right,
  );
  return positions.length > 0
    ? { bookId: form.bookId, chapterPositions: positions }
    : { bookId: form.bookId };
}

/**
 * Vocabulary and listening tasks take their resource from the form. Other types have no
 * resource editor and keep what the edited task had (a generated review task names its book).
 */
function resourceOf(form: PlanTaskForm, base: PlanTask | undefined): PlanTaskResource {
  if (form.taskType === 'vocabulary') return vocabularyResource(form);
  if (form.taskType === 'listening') {
    return form.materialId === undefined ? {} : { materialId: form.materialId };
  }
  return base?.taskType === form.taskType ? { ...base.resource } : {};
}

/** The API input of a valid form; `base` is the task being edited or the template being used. */
export function taskInputFromForm(
  form: PlanTaskForm,
  isTemplate: boolean,
  base?: PlanTask,
): PlanTaskInput {
  const endDate = form.repeatRule === 'daily' ? form.endDate : '';
  return {
    title: form.title.trim(),
    taskType: form.taskType,
    startDate: form.startDate,
    ...(endDate === '' ? {} : { endDate }),
    repeatRule: form.repeatRule,
    resource: resourceOf(form, base),
    note: form.note.trim(),
    isTemplate,
  };
}

/** A stored task as input again, e.g. to keep a copy of it as a template. */
export function taskInputFromTask(task: PlanTask, isTemplate: boolean): PlanTaskInput {
  return {
    title: task.title,
    taskType: task.taskType,
    startDate: task.startDate,
    ...(task.endDate === undefined ? {} : { endDate: task.endDate }),
    repeatRule: task.repeatRule,
    resource: { ...task.resource },
    note: task.note,
    isTemplate,
  };
}
