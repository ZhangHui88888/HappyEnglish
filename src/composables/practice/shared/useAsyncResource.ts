import { ref, type Ref } from 'vue';

export interface AsyncResource<T> {
  /** Result of the newest successful load; a failed reload keeps the previous value. */
  data: Ref<T | undefined>;
  loading: Ref<boolean>;
  /** What the newest load failed with, `undefined` while loading and after a success. */
  error: Ref<unknown>;
  /** Runs the loader again. Never rejects: a failure lands in `error`. */
  reload: () => Promise<void>;
}

/**
 * Loading / error / data state of one request, to be rendered with `PracticeAsyncState`.
 * The loader runs right away unless `immediate` is `false`. When loads overlap, only the one
 * started last may change the state.
 */
export function useAsyncResource<T>(
  load: () => Promise<T>,
  options: { immediate?: boolean } = {},
): AsyncResource<T> {
  const immediate = options.immediate ?? true;
  const data = ref<T>();
  const loading = ref(immediate);
  const error = ref<unknown>();
  let latestCall = 0;

  async function reload(): Promise<void> {
    const call = ++latestCall;
    loading.value = true;
    error.value = undefined;
    try {
      const result = await load();
      if (call === latestCall) data.value = result;
    } catch (cause) {
      // A rejection without a reason must still count as a failure, never as "no error".
      if (call === latestCall) error.value = cause ?? new Error('Request failed');
    } finally {
      if (call === latestCall) loading.value = false;
    }
  }

  if (immediate) void reload();
  return { data, loading, error, reload };
}
