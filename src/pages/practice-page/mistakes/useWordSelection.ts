import { computed, reactive, shallowRef } from 'vue';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { LearnerWordItem } from 'src/models/practice';

/** Checked rows of a word list. Reactive: read it as `selection.keys`. */
export interface WordSelection {
  /** Checked words that are on the list, in list order. */
  readonly keys: string[];
  readonly allSelected: boolean;
  /** Some but not all rows are checked (the "select all" box shows a dash). */
  readonly someSelected: boolean;
  /** More words are checked than one session or one removal accepts. */
  readonly tooMany: boolean;
  isSelected: (wordKey: string) => boolean;
  setSelected: (wordKey: string, selected: boolean) => void;
  /** Checks every row, or clears the selection when every row is checked already. */
  toggleAll: () => void;
  clear: () => void;
}

export function useWordSelection(list: {
  readonly items: readonly LearnerWordItem[];
}): WordSelection {
  const chosen = shallowRef<ReadonlySet<string>>(new Set());
  const keys = computed(() =>
    list.items.map((item) => item.wordKey).filter((key) => chosen.value.has(key)),
  );
  const allSelected = computed(
    () => list.items.length > 0 && keys.value.length === list.items.length,
  );
  const someSelected = computed(() => keys.value.length > 0 && !allSelected.value);
  const tooMany = computed(() => keys.value.length > PRACTICE_LIMITS.selectionWordKeys);

  const isSelected = (wordKey: string): boolean => chosen.value.has(wordKey);

  const setSelected = (wordKey: string, selected: boolean): void => {
    const next = new Set(chosen.value);
    if (selected) next.add(wordKey);
    else next.delete(wordKey);
    chosen.value = next;
  };

  const toggleAll = (): void => {
    chosen.value = allSelected.value ? new Set() : new Set(list.items.map((item) => item.wordKey));
  };

  const clear = (): void => {
    chosen.value = new Set();
  };

  return reactive({
    keys,
    allSelected,
    someSelected,
    tooMany,
    isSelected,
    setSelected,
    toggleAll,
    clear,
  });
}
