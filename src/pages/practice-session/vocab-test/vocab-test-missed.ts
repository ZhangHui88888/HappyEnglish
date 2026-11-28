/**
 * The words a vocabulary test found unknown. Only the finish response lists them, so a copy
 * stays in localStorage until they are saved or discarded: a reload of the result page (or the
 * result opened again from the history) still offers them. "Save all to my saved words": the
 * missed words come without dictionary ids, so each one is saved by its headword
 * (`PUT /words/favorite`).
 */
import { ref, shallowRef, type Ref, type ShallowRef } from 'vue';
import type { VocabTestResult } from 'src/models/practice-plan';
import { PracticeApi } from 'src/services/practice-api';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { toLocalDate } from 'src/utils/practice-dates';
import { isRecord, testStorage } from './vocab-test-storage';

export type VocabTestMissedWord = VocabTestResult['missed'][number];

/** Missed words of the newest finished tests that were neither saved nor discarded. */
const storage = testStorage('happyenglish-practice-vocab-test-missed');

const isMissedWord = (value: unknown): value is VocabTestMissedWord =>
  isRecord(value) && typeof value.headword === 'string' && typeof value.meaning === 'string';

/** Keeps the missed words of a finished test until they are saved or discarded. */
export function rememberMissed(testId: number, words: readonly VocabTestMissedWord[]): void {
  if (words.length > 0) storage.write(testId, words);
}

/** The kept missed words of a test; `undefined` when there are none (or they are unreadable). */
export function restoreMissed(testId: number): VocabTestMissedWord[] | undefined {
  const stored = storage.read(testId);
  return Array.isArray(stored) && stored.length > 0 && stored.every(isMissedWord)
    ? stored
    : undefined;
}

export function forgetMissed(testId: number): void {
  storage.forget(testId);
}

export interface MissedWordSaver {
  /** Headwords saved so far. */
  saved: ShallowRef<ReadonlySet<string>>;
  saving: Ref<boolean>;
  /** Why the last word that could not be saved failed; cleared when saving starts again. */
  error: Ref<unknown>;
  /** Saves every word not saved yet; never rejects. */
  saveAll: (words: readonly VocabTestMissedWord[]) => Promise<void>;
}

/** Must be called inside the run's effect scope (it reads the preferences store). */
export function createMissedWordSaver(): MissedWordSaver {
  const store = usePracticePreferencesStore();
  const saved = shallowRef<ReadonlySet<string>>(new Set());
  const saving = ref(false);
  const error = ref<unknown>();

  async function saveWord(headword: string, localDate: string): Promise<void> {
    const addToReview = store.preferences.review.addFavoritesToReview;
    await PracticeApi.setFavorite({
      headword,
      favorite: true,
      ...(addToReview ? { addToReview: true, localDate } : {}),
    });
    saved.value = new Set([...saved.value, headword]);
  }

  async function saveAll(words: readonly VocabTestMissedWord[]): Promise<void> {
    if (saving.value) return;
    saving.value = true;
    error.value = undefined;
    const localDate = toLocalDate();
    // One request after the other: a test can miss sixty words and the API pool is small.
    for (const { headword } of words) {
      if (saved.value.has(headword)) continue;
      try {
        await saveWord(headword, localDate);
      } catch (cause) {
        error.value = cause ?? new Error('Saving the word failed');
      }
    }
    saving.value = false;
  }

  return { saved, saving, error, saveAll };
}
