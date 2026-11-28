import { useI18n } from 'vue-i18n';
import { useConfirm } from 'primevue/useconfirm';

export interface PlanQuestion {
  header: string;
  message: string;
  /** Label of the (destructive) confirm button. */
  acceptLabel: string;
  accept: () => void;
}

/** Asks through the practice page's shared `ConfirmDialog` (group `practice`). */
export function usePlanConfirm(): (question: PlanQuestion) => void {
  const { t } = useI18n();
  const confirm = useConfirm();
  return (question) =>
    confirm.require({
      group: 'practice',
      defaultFocus: 'reject',
      header: question.header,
      message: question.message,
      icon: 'pi pi-exclamation-triangle',
      rejectProps: {
        label: t('practice.common.actions.cancel'),
        severity: 'secondary',
        text: true,
      },
      acceptProps: { label: question.acceptLabel, severity: 'danger' },
      accept: question.accept,
    });
}
