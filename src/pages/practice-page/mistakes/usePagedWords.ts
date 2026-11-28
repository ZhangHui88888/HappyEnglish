import { computed, reactive, ref, shallowRef } from 'vue';
import type { LearnerWordItem, PagedResult } from 'src/models/practice';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';

/** Rows asked for per request. */
export const WORD_LIST_PAGE_SIZE = 50;

export type WordPageLoader = (
  page: number,
  pageSize: number,
) => Promise<PagedResult<LearnerWordItem>>;

/** A word list loaded page by page with "load more". Reactive: read it as `list.items`. */
export interface PagedWords {
  readonly items: LearnerWordItem[];
  /** Rows the server has in total (minus the rows discarded since). */
  readonly total: number;
  /** State of the first page, for `PracticeAsyncState`. */
  readonly loading: boolean;
  readonly error: unknown;
  readonly hasMore: boolean;
  readonly loadingMore: boolean;
  readonly moreError: unknown;
  /** Starts again from the first page. Never rejects. */
  reload: () => Promise<void>;
  /** Appends the next page. Never rejects: a failure lands in `moreError`. */
  loadMore: () => Promise<void>;
  /**
   * Takes rows off the list after the server dropped them (removed, unsaved, un-marked). When no
   * loaded row is left but the server still has some, the first page is loaded again.
   */
  discard: (wordKeys: readonly string[]) => void;
}

/**
 * Paged word list on top of `useAsyncResource` (the first page). Later pages are appended
 * without duplicates; a reload drops the answers of requests started before it.
 */
export function usePagedWords(loadPage: WordPageLoader): PagedWords {
  const items = shallowRef<LearnerWordItem[]>([]);
  const total = ref(0);
  const exhausted = ref(false);
  const loadingMore = ref(false);
  const moreError = ref<unknown>();
  let generation = 0;

  function accept(result: PagedResult<LearnerWordItem>, replace: boolean): void {
    const base = replace ? [] : items.value;
    const known = new Set(base.map((item) => item.wordKey));
    const fresh = result.items.filter((item) => !known.has(item.wordKey));
    items.value = [...base, ...fresh];
    total.value = Math.max(result.total, items.value.length);
    exhausted.value = !replace && fresh.length === 0;
  }

  const first = useAsyncResource(async () => {
    const call = ++generation;
    loadingMore.value = false;
    moreError.value = undefined;
    const result = await loadPage(1, WORD_LIST_PAGE_SIZE);
    if (call === generation) accept(result, true);
    return result;
  });

  async function loadMore(): Promise<void> {
    if (loadingMore.value) return;
    const call = generation;
    loadingMore.value = true;
    moreError.value = undefined;
    try {
      // Discarded rows shift the server's pages: asking for the page that holds the first
      // unseen row and dropping the duplicates never skips a row.
      const page = Math.floor(items.value.length / WORD_LIST_PAGE_SIZE) + 1;
      const result = await loadPage(page, WORD_LIST_PAGE_SIZE);
      if (call === generation) accept(result, false);
    } catch (cause) {
      if (call === generation) moreError.value = cause ?? new Error('Request failed');
    } finally {
      if (call === generation) loadingMore.value = false;
    }
  }

  function discard(wordKeys: readonly string[]): void {
    const drop = new Set(wordKeys);
    const kept = items.value.filter((item) => !drop.has(item.wordKey));
    total.value = Math.max(kept.length, total.value - (items.value.length - kept.length));
    items.value = kept;
    // An emptied page is not an empty list while the server has more rows.
    if (kept.length === 0 && total.value > 0) void first.reload();
  }

  const hasMore = computed(() => !exhausted.value && items.value.length < total.value);

  return reactive({
    items,
    total,
    loading: first.loading,
    error: first.error,
    hasMore,
    loadingMore,
    moreError,
    reload: first.reload,
    loadMore,
    discard,
  });
}
