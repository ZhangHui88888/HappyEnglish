import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import type { WordChapterRef } from 'src/models/practice';
import type { PlanTaskResource } from 'src/models/practice-plan';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import {
  blankTaskForm,
  chapterRefsAt,
  taskFormFrom,
  taskInputFromForm,
  validateTaskForm,
  type PlanTaskErrors,
  type PlanTaskForm,
} from 'src/services/practice/plan/plan-task-form';
import { toLocalDate } from 'src/utils/practice-dates';
import type { PlanTaskDraft } from './plan-view-types';

export type PlanSaveKind = 'task' | 'template';

export interface PlanTaskDialogState {
  /** Turns the draft into a form; vocabulary tasks need their chapters looked up first. */
  prepared: AsyncResource<PlanTaskForm>;
  form: Ref<PlanTaskForm>;
  /** Merges changed fields into the current form. */
  patchForm: (change: Partial<PlanTaskForm>) => void;
  /** Validation errors, shown once the user tried to save. */
  shownErrors: ComputedRef<PlanTaskErrors>;
  saving: Ref<boolean>;
  saveError: Ref<unknown>;
  open: () => void;
  save: (asTemplate: boolean) => Promise<void>;
}

/** Chapter positions → chapters of the book as it is now; a deleted book drops the link. */
async function resolveBook(
  resource: PlanTaskResource,
): Promise<{ bookId: number | undefined; chapters: WordChapterRef[] }> {
  const { bookId, chapterPositions = [] } = resource;
  if (bookId === undefined || chapterPositions.length === 0) return { bookId, chapters: [] };
  try {
    const { book } = await PracticeApi.getBook(bookId);
    return { bookId, chapters: chapterRefsAt(book.chapters, chapterPositions) };
  } catch (error) {
    if (error instanceof ApiError && error.code === 'book_not_found') {
      return { bookId: undefined, chapters: [] };
    }
    throw error;
  }
}

async function formFor(draft: PlanTaskDraft): Promise<PlanTaskForm> {
  if (draft.mode === 'add') return blankTaskForm(draft.date);
  const form = taskFormFrom(draft.task, await resolveBook(draft.task.resource));
  // A template becomes a new task on the chosen day; its old dates do not matter.
  return draft.mode === 'edit' ? form : { ...form, startDate: draft.date, endDate: '' };
}

/**
 * Add / edit / from-template dialog. Saving creates or updates the task; "save as common task"
 * stores the form as a new template instead (from an edited task it keeps that task's resource).
 */
export function usePlanTaskDialog(
  draft: () => PlanTaskDraft,
  onSaved: (kind: PlanSaveKind) => void,
): PlanTaskDialogState {
  const prepared = useAsyncResource(() => formFor(draft()), { immediate: false });
  const form = ref<PlanTaskForm>(blankTaskForm(toLocalDate()));
  const submitted = ref(false);
  const saving = ref(false);
  const saveError = ref<unknown>();

  watch(prepared.data, (value) => {
    if (value) form.value = { ...value };
  });

  const errors = computed(() => validateTaskForm(form.value));
  const shownErrors = computed(() => (submitted.value ? errors.value : {}));

  const open = (): void => {
    submitted.value = false;
    saveError.value = undefined;
    void prepared.reload();
  };

  const persist = (asTemplate: boolean): Promise<unknown> => {
    const current = draft();
    const base = current.mode === 'add' ? undefined : current.task;
    const input = taskInputFromForm(form.value, asTemplate, base);
    return current.mode === 'edit' && !asTemplate
      ? PracticePlanApi.updateTask(current.task.id, input)
      : PracticePlanApi.createTask(input);
  };

  const save = async (asTemplate: boolean): Promise<void> => {
    submitted.value = true;
    if (Object.keys(errors.value).length > 0) return;
    saving.value = true;
    saveError.value = undefined;
    try {
      await persist(asTemplate);
      onSaved(asTemplate ? 'template' : 'task');
    } catch (error) {
      saveError.value = error;
    } finally {
      saving.value = false;
    }
  };

  const patchForm = (change: Partial<PlanTaskForm>): void => {
    form.value = { ...form.value, ...change };
  };

  return { prepared, form, patchForm, shownErrors, saving, saveError, open, save };
}
