/**
 * Saving words to the saved-word list from the walkman. The server's answer is the truth: the
 * star changes once `PUT /words/favorite` has succeeded; a failure is kept for an inline notice.
 */
import { ref, type Ref } from 'vue';
import type { PracticeWord } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { toLocalDate } from 'src/utils/practice-dates';

export interface WalkmanFavorites {
  saving: Ref<boolean>;
  error: Ref<unknown>;
  isSaved: (word: PracticeWord) => boolean;
  /** Saves or un-saves `word`; a new save also schedules it for review when asked to. */
  toggle: (word: PracticeWord, addToReview: boolean) => Promise<void>;
}

export function createWalkmanFavorites(): WalkmanFavorites {
  /** Saved state per word key once this run changed it. */
  const saved = ref<Record<string, boolean>>({});
  const saving = ref(false);
  const error = ref<unknown>(null);

  const isSaved = (word: PracticeWord): boolean =>
    saved.value[word.wordKey] ?? word.state.isFavorite;

  async function toggle(word: PracticeWord, addToReview: boolean): Promise<void> {
    if (saving.value) return;
    const favorite = !isSaved(word);
    saving.value = true;
    error.value = null;
    try {
      const { state } = await PracticeApi.setFavorite({
        wordKey: word.wordKey,
        favorite,
        ...(favorite && addToReview ? { addToReview: true, localDate: toLocalDate() } : {}),
      });
      saved.value = { ...saved.value, [word.wordKey]: state.isFavorite };
    } catch (cause) {
      error.value = cause ?? new Error('Saving the word failed');
    } finally {
      saving.value = false;
    }
  }

  return { saving, error, isSaved, toggle };
}
