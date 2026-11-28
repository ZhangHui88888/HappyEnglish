/**
 * The Review tab's data: the current review summary (reloaded when the daily limit changes)
 * and "clear the review schedule" behind the practice confirmation dialog. While the
 * confirmation is open it sits on top of the overlay close stack, so Escape closes it first.
 */
import { ref, watch, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useConfirm } from 'primevue/useconfirm';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import { useOverlayCloseStack } from 'src/composables/useOverlayCloseStack';
import type { ReviewSummary } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

export interface ReviewSchedule {
  summary: AsyncResource<ReviewSummary>;
  clearing: Ref<boolean>;
  /** Words taken out of review by the last clear. */
  cleared: Ref<number | null>;
  clearError: Ref<unknown>;
  askClear: () => void;
}

export function useReviewSchedule(): ReviewSchedule {
  const { t } = useI18n();
  const confirm = useConfirm();
  const store = usePracticePreferencesStore();
  const summary = useAsyncResource(() =>
    PracticeApi.getReviewSummary({ dailyLimit: store.preferences.review.dailyLimit }),
  );
  const confirmOpen = ref(false);
  const clearing = ref(false);
  const cleared = ref<number | null>(null);
  const clearError = ref<unknown>(null);

  watch(
    () => store.preferences.review.dailyLimit,
    () => void summary.reload(),
  );

  async function clear(): Promise<void> {
    clearing.value = true;
    cleared.value = null;
    clearError.value = null;
    try {
      cleared.value = (await PracticeApi.clearReview()).cleared;
      await summary.reload();
    } catch (error) {
      clearError.value = error ?? new Error('Clearing failed');
    } finally {
      clearing.value = false;
    }
  }

  const closeConfirm = (): void => {
    confirmOpen.value = false;
  };

  function askClear(): void {
    confirmOpen.value = true;
    confirm.require({
      group: 'practice',
      defaultFocus: 'reject',
      header: t('practice.settings.review.clearConfirmTitle'),
      message: t('practice.settings.review.clearConfirmMessage'),
      icon: 'pi pi-exclamation-triangle',
      rejectProps: {
        label: t('practice.common.actions.cancel'),
        severity: 'secondary',
        outlined: true,
      },
      acceptProps: { label: t('practice.settings.review.clearConfirm'), severity: 'danger' },
      accept: () => {
        closeConfirm();
        void clear();
      },
      reject: closeConfirm,
      onHide: closeConfirm,
    });
  }

  useOverlayCloseStack({
    isOpen: confirmOpen,
    onClose: () => {
      confirm.close();
      closeConfirm();
    },
  });

  return { summary, clearing, cleared, clearError, askClear };
}
