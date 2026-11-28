import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

export type ReadingMode = 'chinese' | 'english' | 'bilingual';
export type WordPronunciationMode = 'en-GB' | 'en-US';
const storageKey = 'happyenglish-reading-preferences';

export const useReaderStore = defineStore('reader', () => {
  const mode = ref<ReadingMode>('bilingual');
  const englishFirst = ref(false);
  const highlightVocabulary = ref(false);
  const wordPronunciation = ref<WordPronunciationMode>('en-GB');
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (['chinese', 'english', 'bilingual'].includes(saved?.mode)) mode.value = saved.mode;
    englishFirst.value = saved?.englishFirst === true;
    highlightVocabulary.value = saved?.highlightVocabulary === true;
    if (['en-GB', 'en-US'].includes(saved?.wordPronunciation)) {
      wordPronunciation.value = saved.wordPronunciation;
    }
  } catch {
    // Storage can be unavailable; reading still works with in-memory preferences.
  }
  watch([mode, englishFirst, highlightVocabulary, wordPronunciation], () => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          mode: mode.value,
          englishFirst: englishFirst.value,
          highlightVocabulary: highlightVocabulary.value,
          wordPronunciation: wordPronunciation.value,
        }),
      );
    } catch {
      /* Keep in-memory preferences when storage is full or blocked. */
    }
  });
  return { mode, englishFirst, highlightVocabulary, wordPronunciation };
});
