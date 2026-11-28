import { computed, ref, type ComputedRef, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useConfirm } from 'primevue/useconfirm';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import type { PagedResult } from 'src/models/practice';
import type { SentenceErrorItem } from 'src/models/practice-listening';
import { PracticeListeningApi } from 'src/services/practice-listening-api';

/** Rows per page of the sentence mistakes panel. */
export const SENTENCE_MISTAKES_PAGE_SIZE = 20;

export interface SentenceMistakes {
  items: ComputedRef<SentenceErrorItem[]>;
  total: ComputedRef<number>;
  /** Index of the first row of the page, for the paginator. */
  first: ComputedRef<number>;
  initialLoading: ComputedRef<boolean>;
  error: Ref<unknown>;
  reload: () => void;
  goToPage: (page: number) => void;
  selected: Ref<number[]>;
  allSelected: ComputedRef<boolean>;
  toggle: (id: number) => void;
  toggleAll: () => void;
  /** How many sentences the newest removal took out of the mistake book. */
  removed: Ref<number | undefined>;
  removeError: Ref<unknown>;
  clearNotice: () => void;
  askRemove: () => void;
}

/** Paged sentence mistakes with a selection on the current page and their removal. */
export function useSentenceMistakes(): SentenceMistakes {
  const { t } = useI18n();
  const confirm = useConfirm();
  const page = ref(1);
  const selected = ref<number[]>([]);
  const removed = ref<number>();
  const removeError = ref<unknown>();
  const resource = useAsyncResource<PagedResult<SentenceErrorItem>>(() =>
    PracticeListeningApi.listSentenceErrors({
      page: page.value,
      pageSize: SENTENCE_MISTAKES_PAGE_SIZE,
    }),
  );

  const items = computed(() => resource.data.value?.items ?? []);
  const total = computed(() => resource.data.value?.total ?? 0);
  const first = computed(() => (page.value - 1) * SENTENCE_MISTAKES_PAGE_SIZE);
  const initialLoading = computed(
    () => resource.loading.value && resource.data.value === undefined,
  );
  const allSelected = computed(
    () => items.value.length > 0 && items.value.every(({ id }) => selected.value.includes(id)),
  );

  const reload = (): void => {
    void resource.reload();
  };

  const goToPage = (next: number): void => {
    page.value = Math.max(1, next);
    selected.value = [];
    reload();
  };

  const toggle = (id: number): void => {
    selected.value = selected.value.includes(id)
      ? selected.value.filter((value) => value !== id)
      : [...selected.value, id];
  };

  const toggleAll = (): void => {
    selected.value = allSelected.value ? [] : items.value.map(({ id }) => id);
  };

  const clearNotice = (): void => {
    removed.value = undefined;
    removeError.value = undefined;
  };

  async function remove(ids: number[]): Promise<void> {
    clearNotice();
    try {
      const result = await PracticeListeningApi.removeSentenceErrors(ids);
      removed.value = result.removed;
    } catch (error) {
      // The selection stays, so the removal can simply be tried again.
      removeError.value = error ?? new Error('Remove failed');
      return;
    }
    // The selection is always on the current page; a page it emptied gives way to the one before.
    const emptied = ids.length >= items.value.length && page.value > 1;
    goToPage(emptied ? page.value - 1 : page.value);
  }

  const askRemove = (): void => {
    const ids = [...selected.value];
    if (ids.length === 0) return;
    confirm.require({
      group: 'practice',
      defaultFocus: 'reject',
      header: t('practice.listening.mistakes.removeHeader'),
      message: t('practice.listening.mistakes.removeMessage', { count: ids.length }),
      icon: 'pi pi-exclamation-triangle',
      rejectProps: {
        label: t('practice.common.actions.cancel'),
        severity: 'secondary',
        outlined: true,
      },
      acceptProps: { label: t('practice.common.actions.remove'), severity: 'danger' },
      accept: () => void remove(ids),
    });
  };

  return {
    items,
    total,
    first,
    initialLoading,
    error: resource.error,
    reload,
    goToPage,
    selected,
    allSelected,
    toggle,
    toggleAll,
    removed,
    removeError,
    clearNotice,
    askRemove,
  };
}
