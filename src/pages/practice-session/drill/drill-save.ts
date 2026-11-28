/** Storing a finished drill run: one `POST /activity-sessions`, retried by hand after a failure. */
import { computed, type ComputedRef, type Ref } from 'vue';
import type { StartActivitySessionInput } from 'src/models/practice';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { PracticeApi } from 'src/services/practice-api';

export type DrillSaveState = 'saving' | 'saved' | 'failed';

export interface DrillSave {
  state: ComputedRef<DrillSaveState>;
  /** Why the last attempt failed; `undefined` while saving and after a success. */
  error: Ref<unknown>;
  /** Sends a finished run; it replaces any run stored before. */
  store: (activity: StartActivitySessionInput) => void;
  /** Sends the last run again. Never rejects. */
  retry: () => Promise<void>;
}

/** Must run inside the run's effect scope. */
export function useDrillSave(): DrillSave {
  let activity: StartActivitySessionInput | undefined;
  const resource = useAsyncResource(
    () =>
      activity
        ? PracticeApi.startActivitySession(activity)
        : Promise.reject(new Error('The drill is not finished.')),
    { immediate: false },
  );
  const state = computed<DrillSaveState>(() => {
    if (resource.loading.value) return 'saving';
    return resource.error.value === undefined ? 'saved' : 'failed';
  });

  function store(next: StartActivitySessionInput): void {
    activity = next;
    void resource.reload();
  }

  return { state, error: resource.error, store, retry: resource.reload };
}
