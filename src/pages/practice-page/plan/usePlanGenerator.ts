import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { WordBookChapter } from 'src/models/practice';
import type { PlanGenerateResult } from 'src/models/practice-plan';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { practiceErrorKey } from 'src/services/practice-error';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { formatLocalDate } from 'src/services/practice/plan/plan-format';
import {
  blankGeneratorForm,
  fitTitle,
  generateInput,
  generatorBooks,
  previewPlan,
  validateGeneratorForm,
  type GeneratorErrors,
  type PlanGeneratorForm,
  type PlanPreview,
} from 'src/services/practice/plan/plan-generator';
import { toLocalDate } from 'src/utils/practice-dates';
import { usePlanConfirm } from './usePlanConfirm';

export interface PlanOption {
  value: number;
  label: string;
}

export interface PlanGeneratorState {
  form: Ref<PlanGeneratorForm>;
  /** Merges changed fields into the current form. */
  patchForm: (change: Partial<PlanGeneratorForm>) => void;
  books: AsyncResource<PlanOption[]>;
  /** Chapters of the chosen book (start chapter and preview). */
  chapters: AsyncResource<WordBookChapter[]>;
  chapterOptions: ComputedRef<PlanOption[]>;
  /** Validation errors, shown once the user tried to generate. */
  shownErrors: ComputedRef<GeneratorErrors>;
  preview: ComputedRef<PlanPreview | undefined>;
  /** Valid form, chapters loaded, but every chapter is practised already. */
  nothingLeft: ComputedRef<boolean>;
  saving: Ref<boolean>;
  errorText: ComputedRef<string>;
  open: (defaultDate: string) => void;
  submit: () => Promise<void>;
}

const isCode = (error: unknown, code: string): boolean =>
  error instanceof ApiError && error.code === code;

/**
 * Plan generator dialog (SPEC 6.16): localised task titles, a preview of the days, and the
 * `plan_exists` answer turned into a "replace the existing plan?" confirmation. `onGenerated`
 * learns whether the new plan replaced tasks of an older one (which cannot be restored).
 */
export function usePlanGenerator(
  onGenerated: (result: PlanGenerateResult, replaced: boolean) => void,
): PlanGeneratorState {
  const { t, locale } = useI18n();
  const ask = usePlanConfirm();
  const { bookTitle, chapterTitle } = usePracticeLabels();
  const form = ref<PlanGeneratorForm>(blankGeneratorForm(toLocalDate()));
  const submitted = ref(false);
  const saving = ref(false);
  const saveError = ref<unknown>();

  const books = useAsyncResource(
    async () =>
      generatorBooks((await PracticeApi.listBooks()).books).map((book) => ({
        value: book.id,
        label: bookTitle(book),
      })),
    { immediate: false },
  );
  const chapters = useAsyncResource(
    async () => {
      const { bookId } = form.value;
      return bookId === undefined ? [] : (await PracticeApi.getBook(bookId)).book.chapters;
    },
    { immediate: false },
  );
  watch(
    () => form.value.bookId,
    () => {
      form.value = { ...form.value, fromPosition: null };
      void chapters.reload();
    },
  );

  const chapterOptions = computed(() =>
    (chapters.data.value ?? []).map((chapter) => ({
      value: chapter.position,
      label: chapterTitle(chapter),
    })),
  );
  const errors = computed(() => validateGeneratorForm(form.value));
  const shownErrors = computed(() => (submitted.value ? errors.value : {}));
  /** The chosen book's chapters, once loaded for a form that can be generated. */
  const plannable = computed(() => {
    const ready = !chapters.loading.value && chapters.error.value === undefined;
    return ready && Object.keys(errors.value).length === 0 ? chapters.data.value : undefined;
  });
  const preview = computed(() =>
    plannable.value ? previewPlan(plannable.value, form.value) : undefined,
  );
  const nothingLeft = computed(() => plannable.value !== undefined && preview.value === undefined);
  const errorText = computed(() => {
    const error = saveError.value;
    if (error === undefined) return '';
    // The server's way of saying that every chapter is practised already.
    return isCode(error, 'no_words_available')
      ? t('practice.plan.generator.allPractised')
      : t(practiceErrorKey(error));
  });

  const open = (defaultDate: string): void => {
    form.value = blankGeneratorForm(defaultDate);
    submitted.value = false;
    saveError.value = undefined;
    void books.reload();
  };

  const titles = (bookId: number): { title: string; reviewTitle: string } => {
    const name = books.data.value?.find((option) => option.value === bookId)?.label ?? '';
    const build = (book: string): string => t('practice.plan.generator.taskTitle', { book });
    return {
      title: fitTitle(build, name, PRACTICE_LIMITS.planTitleLength),
      reviewTitle: t('practice.plan.generator.reviewTitle'),
    };
  };

  const askReplace = (): void => {
    const date = formatLocalDate(form.value.startDate, locale.value, { dateStyle: 'medium' });
    ask({
      header: t('practice.plan.generator.replaceHeader'),
      message: t('practice.plan.generator.replaceMessage', { date }),
      acceptLabel: t('practice.plan.generator.replace'),
      accept: () => void generate(true),
    });
  };

  async function generate(replace: boolean): Promise<void> {
    submitted.value = true;
    const { bookId } = form.value;
    if (bookId === undefined || preview.value === undefined) return;
    saving.value = true;
    saveError.value = undefined;
    try {
      const input = generateInput(bookId, form.value, titles(bookId), replace);
      onGenerated(await PracticePlanApi.generatePlan(input), replace);
    } catch (error) {
      if (!replace && isCode(error, 'plan_exists')) askReplace();
      else saveError.value = error;
    } finally {
      saving.value = false;
    }
  }

  return {
    form,
    patchForm: (change) => {
      form.value = { ...form.value, ...change };
    },
    books,
    chapters,
    chapterOptions,
    shownErrors,
    preview,
    nothingLeft,
    saving,
    errorText,
    open,
    submit: () => generate(false),
  };
}
