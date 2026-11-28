import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import type { VocabularyEntry } from 'src/models/learning';
import { useVocabularyStore } from 'src/stores/vocabulary';

/** The two groups of the reading word list: words still to learn and words marked as known. */
export type VocabularyGroup = 'learning' | 'mastered';

/** Words shown per page. */
const PAGE_SIZE = 40;

export interface VocabularyFilter {
  group: Ref<VocabularyGroup>;
  query: Ref<string>;
  /** 1-based; kept within `pages`. */
  page: Ref<number>;
  pages: ComputedRef<number>;
  /** Words of the group that match the search. */
  matches: ComputedRef<VocabularyEntry[]>;
  /** The matches on the current page. */
  visible: ComputedRef<VocabularyEntry[]>;
}

/**
 * Group, search and paging of the reading word list. A new search or group starts at the first
 * page; marking words (which moves them to the other group) keeps the page within range.
 */
export function useVocabularyFilter(entries: () => readonly VocabularyEntry[]): VocabularyFilter {
  const vocabulary = useVocabularyStore();
  const group = ref<VocabularyGroup>('learning');
  const query = ref('');
  const page = ref(1);

  const matches = computed(() => {
    const search = query.value.trim().toLowerCase();
    const wantMastered = group.value === 'mastered';
    return entries().filter(
      (entry) =>
        vocabulary.isMastered(entry.id) === wantMastered &&
        (!search ||
          entry.headword.toLowerCase().includes(search) ||
          entry.definitionZh.includes(search)),
    );
  });
  const pages = computed(() => Math.max(1, Math.ceil(matches.value.length / PAGE_SIZE)));
  const visible = computed(() =>
    matches.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
  );

  watch([query, group], () => {
    page.value = 1;
  });
  watch(pages, (count) => {
    page.value = Math.min(page.value, count);
  });

  return { group, query, page, pages, matches, visible };
}
