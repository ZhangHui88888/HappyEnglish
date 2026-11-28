import { computed, ref, type ComputedRef, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { WordBookInput, WordBookSaveResult } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import {
  draftFromInput,
  draftProblems,
  draftSnapshot,
  emptyDraft,
  toBookInput,
  type CustomBookDraft,
} from './custom-book-draft';
import { useBooksFeedback } from './useBooksFeedback';

export interface CustomBookEditor {
  draft: Ref<CustomBookDraft>;
  /** The stored submission of the edited book (`GET /books/:id/source`). */
  source: AsyncResource<WordBookInput | undefined>;
  /** The draft is filled (always in create mode, after the source loaded in edit mode). */
  ready: Ref<boolean>;
  submitted: Ref<boolean>;
  saving: Ref<boolean>;
  saveError: Ref<unknown>;
  /** The last successful save of this opening of the editor. */
  result: Ref<WordBookSaveResult | null>;
  editing: ComputedRef<boolean>;
  /** Starts over: an empty draft, or the edited book's stored submission. */
  open: () => Promise<void>;
  /** Validates, confirms a replace, saves; resolves the result, `undefined` when nothing was saved. */
  save: () => Promise<WordBookSaveResult | undefined>;
  /** Resolves `true` when the editor may close (no unsaved edits, or the learner discards them). */
  confirmDiscard: () => Promise<boolean>;
}

/** State and actions of the create / edit dialog of custom word books (SPEC 6.2). */
export function useCustomBookEditor(options: {
  bookId: () => number | undefined;
  onSaved: (result: WordBookSaveResult) => void;
}): CustomBookEditor {
  const { t } = useI18n();
  const feedback = useBooksFeedback();
  const draft = ref<CustomBookDraft>(emptyDraft());
  const baseline = ref(draftSnapshot(draft.value));
  const ready = ref(false);
  const submitted = ref(false);
  const saving = ref(false);
  const saveError = ref<unknown>(null);
  const result = ref<WordBookSaveResult | null>(null);
  const editing = computed(() => options.bookId() !== undefined);

  const source = useAsyncResource(
    async () => {
      const bookId = options.bookId();
      return bookId === undefined ? undefined : (await PracticeApi.getBookSource(bookId)).input;
    },
    { immediate: false },
  );

  function reset(next: CustomBookDraft): void {
    draft.value = next;
    baseline.value = draftSnapshot(next);
    submitted.value = false;
    saveError.value = null;
    result.value = null;
  }

  async function open(): Promise<void> {
    reset(emptyDraft());
    ready.value = !editing.value;
    if (ready.value) return;
    await source.reload();
    const input = source.data.value;
    if (source.error.value !== undefined || !input) return;
    reset(draftFromInput(input));
    ready.value = true;
  }

  const persist = (input: WordBookInput): Promise<WordBookSaveResult> => {
    const bookId = options.bookId();
    return bookId === undefined
      ? PracticeApi.createBook(input)
      : PracticeApi.updateBook(bookId, input);
  };

  const confirmReplace = (): Promise<boolean> =>
    feedback.confirmAction({
      header: t('practice.books.editor.replaceHeader'),
      message: t('practice.books.editor.replaceMessage'),
      acceptLabel: t('practice.common.actions.save'),
    });

  async function save(): Promise<WordBookSaveResult | undefined> {
    submitted.value = true;
    if (draftProblems(draft.value).length > 0) return undefined;
    if (editing.value && !(await confirmReplace())) return undefined;
    saving.value = true;
    saveError.value = null;
    try {
      const saved = await persist(toBookInput(draft.value));
      baseline.value = draftSnapshot(draft.value);
      result.value = saved;
      feedback.success(t('practice.books.editor.saved', { count: saved.book.wordCount }));
      options.onSaved(saved);
      return saved;
    } catch (error) {
      saveError.value = error;
      return undefined;
    } finally {
      saving.value = false;
    }
  }

  const confirmDiscard = (): Promise<boolean> =>
    draftSnapshot(draft.value) === baseline.value
      ? Promise.resolve(true)
      : feedback.confirmAction({
          header: t('practice.books.editor.discardHeader'),
          message: t('practice.books.editor.discardMessage'),
          acceptLabel: t('practice.books.editor.discard'),
          danger: true,
        });

  return {
    draft,
    source,
    ready,
    submitted,
    saving,
    saveError,
    result,
    editing,
    open,
    save,
    confirmDiscard,
  };
}
