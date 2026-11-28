import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import type { ChapterVocabularyMarker } from 'src/models/learning';

const STORAGE_KEY = 'happyenglish-vocabulary-preferences';

export const useVocabularyStore = defineStore('vocabulary', () => {
  const ieltsEnabled = ref(true);
  const masteredIds = ref<number[]>([]);
  const storageError = ref('');
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    ieltsEnabled.value = saved?.ieltsEnabled !== false;
    if (Array.isArray(saved?.masteredIds)) {
      masteredIds.value = saved.masteredIds.filter(
        (id: unknown): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0,
      );
    }
  } catch {
    /* Use defaults if saved preferences cannot be read. */
  }
  const mastered = computed(() => new Set(masteredIds.value));
  const isMastered = (id: number) => mastered.value.has(id);
  const setMastered = (id: number, value: boolean) => {
    const next = new Set(masteredIds.value);
    if (value) next.add(id);
    else next.delete(id);
    masteredIds.value = [...next];
  };
  const highlightForms = (words: ChapterVocabularyMarker[]) => {
    if (!ieltsEnabled.value) return new Set<string>();
    const excluded = new Set(
      words
        .filter((word) => isMastered(word.entryId))
        .flatMap((word) => [word.headword, ...word.forms])
        .map((form) => form.toLowerCase()),
    );
    return new Set(
      words
        .filter((word) => word.isIelts && !isMastered(word.entryId))
        .flatMap((word) => [word.headword, ...word.forms])
        .map((form) => form.toLowerCase())
        .filter((form) => !excluded.has(form)),
    );
  };
  watch(
    [ieltsEnabled, masteredIds],
    () => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            ieltsEnabled: ieltsEnabled.value,
            masteredIds: masteredIds.value,
          }),
        );
        storageError.value = '';
      } catch {
        storageError.value = '保存失败：浏览器存储不可用，本次修改仅在当前页面有效。';
      }
    },
    { flush: 'sync' },
  );
  return { ieltsEnabled, masteredIds, storageError, isMastered, setMastered, highlightForms };
});
