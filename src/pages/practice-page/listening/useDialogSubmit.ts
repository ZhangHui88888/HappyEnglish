import { ref, type Ref } from 'vue';

export interface DialogSubmit {
  saving: Ref<boolean>;
  /** The failure of the newest request, shown inside the dialog. */
  error: Ref<unknown>;
  /** Field problems are shown once the user tried to submit. */
  attempted: Ref<boolean>;
  /** Marks the attempt; runs `action` only when the input is valid and nothing is saving. */
  submit: (valid: boolean, action: () => Promise<void>) => Promise<void>;
  /** Forgets the attempt and the error (the dialog was closed or opened for another item). */
  reset: () => void;
  clearError: () => void;
}

/** Saving state of the form dialogs of the listening view (custom text, rename). */
export function useDialogSubmit(): DialogSubmit {
  const saving = ref(false);
  const error = ref<unknown>();
  const attempted = ref(false);

  async function submit(valid: boolean, action: () => Promise<void>): Promise<void> {
    attempted.value = true;
    if (!valid || saving.value) return;
    saving.value = true;
    error.value = undefined;
    try {
      await action();
      attempted.value = false;
    } catch (cause) {
      error.value = cause ?? new Error('Request failed');
    } finally {
      saving.value = false;
    }
  }

  const clearError = (): void => {
    error.value = undefined;
  };

  const reset = (): void => {
    attempted.value = false;
    clearError();
  };

  return { saving, error, attempted, submit, reset, clearError };
}
