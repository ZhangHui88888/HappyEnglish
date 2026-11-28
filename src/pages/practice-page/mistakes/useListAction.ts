import { computed, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useConfirm } from 'primevue/useconfirm';

/** Texts of the confirmation asked before a destructive action. */
export interface ListConfirmation {
  header: string;
  message: string;
  acceptLabel: string;
}

/** A task returns the notice shown after it succeeded (`''` for none). */
export type ListTask = () => Promise<string>;

/**
 * The actions of a word list (practice, remove, un-mark): one at a time, the outcome shown
 * inline next to the list. Reactive: read it as `action.busy`.
 */
export interface ListAction {
  readonly busy: boolean;
  /** Name of the running action, `''` while idle. */
  readonly running: string;
  readonly error: unknown;
  readonly notice: string;
  /** Runs `task` unless another action is running. Never rejects: a failure lands in `error`. */
  run: (name: string, task: ListTask) => Promise<void>;
  /** Asks in the practice page's confirm dialog, then runs `task` when accepted. */
  confirmRun: (confirmation: ListConfirmation, name: string, task: ListTask) => void;
}

export function useListAction(): ListAction {
  const { t } = useI18n();
  const confirm = useConfirm();
  const running = ref('');
  const error = ref<unknown>();
  const notice = ref('');

  async function run(name: string, task: ListTask): Promise<void> {
    if (running.value !== '') return;
    running.value = name;
    error.value = undefined;
    notice.value = '';
    try {
      notice.value = await task();
    } catch (cause) {
      error.value = cause ?? new Error('Action failed');
    } finally {
      running.value = '';
    }
  }

  function confirmRun(confirmation: ListConfirmation, name: string, task: ListTask): void {
    confirm.require({
      group: 'practice',
      defaultFocus: 'reject',
      header: confirmation.header,
      message: confirmation.message,
      icon: 'pi pi-exclamation-triangle',
      rejectProps: {
        label: t('practice.common.actions.cancel'),
        severity: 'secondary',
        outlined: true,
      },
      acceptProps: { label: confirmation.acceptLabel, severity: 'danger' },
      accept: () => void run(name, task),
    });
  }

  return reactive({
    busy: computed(() => running.value !== ''),
    running,
    error,
    notice,
    run,
    confirmRun,
  });
}
