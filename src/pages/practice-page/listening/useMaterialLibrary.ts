import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, type LocationQueryValue } from 'vue-router';
import { useConfirm } from 'primevue/useconfirm';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import {
  practiceViewPath,
  usePracticeNavigation,
} from 'src/composables/practice/shared/usePracticeNavigation';
import type { ListeningMaterialSummary } from 'src/models/practice-listening';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import type { ChapterImportTarget } from './useChapterImport';

export interface MaterialLibrary {
  materials: ComputedRef<ListeningMaterialSummary[]>;
  /** Only the first load shows the spinner; a reload keeps the current list on screen. */
  initialLoading: ComputedRef<boolean>;
  error: Ref<unknown>;
  reload: () => void;
  /** A failed delete (the rename dialog shows its own failures). */
  actionError: Ref<unknown>;
  clearActionError: () => void;
  askDelete: (material: ListeningMaterialSummary, onDeleted: () => void) => void;
  /** The material imported from that novel chapter, when it is in the list. */
  chapterMaterial: (chapterId: string) => ListeningMaterialSummary | undefined;
}

/** The materials of the listening view and the actions on them. */
export function useMaterialLibrary(): MaterialLibrary {
  const { t } = useI18n();
  const confirm = useConfirm();
  const resource = useAsyncResource(() => PracticeListeningApi.listMaterials());
  const materials = computed(() => resource.data.value?.materials ?? []);
  const initialLoading = computed(
    () => resource.loading.value && resource.data.value === undefined,
  );
  const actionError = ref<unknown>();

  const reload = (): void => {
    void resource.reload();
  };

  const clearActionError = (): void => {
    actionError.value = undefined;
  };

  async function remove(material: ListeningMaterialSummary, onDeleted: () => void): Promise<void> {
    clearActionError();
    try {
      await PracticeListeningApi.deleteMaterial(material.id);
      onDeleted();
    } catch (error) {
      actionError.value = error ?? new Error('Delete failed');
    }
    await resource.reload();
  }

  const askDelete = (material: ListeningMaterialSummary, onDeleted: () => void): void => {
    confirm.require({
      group: 'practice',
      defaultFocus: 'reject',
      header: t('practice.listening.deleteDialog.header'),
      message: t('practice.listening.deleteDialog.message', { title: material.title }),
      icon: 'pi pi-trash',
      rejectProps: {
        label: t('practice.common.actions.cancel'),
        severity: 'secondary',
        outlined: true,
      },
      acceptProps: { label: t('practice.common.actions.delete'), severity: 'danger' },
      accept: () => void remove(material, onDeleted),
    });
  };

  const chapterMaterial = (chapterId: string): ListeningMaterialSummary | undefined =>
    materials.value.find((item) => item.sourceType === 'chapter' && item.chapterId === chapterId);

  return {
    materials,
    initialLoading,
    error: resource.error,
    reload,
    actionError,
    clearActionError,
    askDelete,
    chapterMaterial,
  };
}

const queryText = (value: LocationQueryValue | LocationQueryValue[] | undefined): string =>
  typeof value === 'string' ? value.trim() : '';

/**
 * `/practice/listening?book=<id>&chapter=<id>` comes from the reader's "intensive listening"
 * button: that chapter is imported on arrival, once. When the import settled (whatever the
 * outcome, a declined replace too) the arrival is replaced by the plain listening URL, so a
 * remount, a reload or a step back in history never imports it again — a deleted material would
 * come back, a declined "replace and reset" would be asked again.
 */
export function useArrivalImport(start: (target: ChapterImportTarget) => Promise<void>): void {
  const route = useRoute();
  const { openView } = usePracticeNavigation();
  const target = computed<ChapterImportTarget | undefined>(() => {
    if (route.path !== practiceViewPath('listening')) return undefined;
    const bookId = queryText(route.query.book);
    const chapterId = queryText(route.query.chapter);
    return bookId && chapterId ? { bookId, chapterId } : undefined;
  });
  const arrival = computed(() =>
    target.value ? `${target.value.bookId}\n${target.value.chapterId}` : '',
  );

  async function arrive(current: ChapterImportTarget, key: string): Promise<void> {
    await start(current);
    // Only while the learner is still on this arrival: never pull them back from elsewhere.
    if (arrival.value === key) openView('listening', undefined, { replace: true });
  }

  watch(
    arrival,
    (key) => {
      if (target.value) void arrive(target.value, key);
    },
    { immediate: true },
  );
}
