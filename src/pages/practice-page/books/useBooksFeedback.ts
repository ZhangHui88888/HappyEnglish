import { useI18n } from 'vue-i18n';
import { useConfirm } from 'primevue/useconfirm';
import { useToastWithHistory } from 'src/composables/useToastHistory';
import { practiceErrorKey } from 'src/services/practice-error';

export interface ConfirmQuestion {
  header: string;
  message: string;
  acceptLabel: string;
  /** Destructive action: red accept button and a warning icon. */
  danger?: boolean;
}

export interface BooksFeedback {
  success: (summary: string) => void;
  /** Toast with the translated message of a failed request. */
  failure: (error: unknown) => void;
  /** Asks through the practice page's `ConfirmDialog`; resolves `true` only when accepted. */
  confirmAction: (question: ConfirmQuestion) => Promise<boolean>;
}

const SUCCESS_LIFE_MS = 3000;
const FAILURE_LIFE_MS = 6000;

/** One-off outcomes of the word book views: toasts and confirmations (`group: 'practice'`). */
export function useBooksFeedback(): BooksFeedback {
  const { t } = useI18n();
  const toast = useToastWithHistory();
  const confirm = useConfirm();

  const success = (summary: string): void => {
    toast.add({ severity: 'success', summary, life: SUCCESS_LIFE_MS });
  };

  const failure = (error: unknown): void => {
    toast.add({ severity: 'error', summary: t(practiceErrorKey(error)), life: FAILURE_LIFE_MS });
  };

  const confirmAction = (question: ConfirmQuestion): Promise<boolean> =>
    new Promise((resolve) => {
      confirm.require({
        group: 'practice',
        defaultFocus: 'reject',
        header: question.header,
        message: question.message,
        icon: question.danger ? 'pi pi-exclamation-triangle' : 'pi pi-question-circle',
        rejectProps: {
          label: t('practice.common.actions.cancel'),
          severity: 'secondary',
          outlined: true,
        },
        acceptProps: {
          label: question.acceptLabel,
          ...(question.danger ? { severity: 'danger' } : {}),
        },
        accept: () => resolve(true),
        reject: () => resolve(false),
        onHide: () => resolve(false),
      });
    });

  return { success, failure, confirmAction };
}
