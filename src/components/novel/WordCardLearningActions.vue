<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DictionaryEntry } from 'src/models/learning';
import { PracticeApi } from 'src/services/practice-api';
import { practiceErrorKey } from 'src/services/practice-error';
import { toWordKey } from 'src/shared/practice-words';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useVocabularyStore } from 'src/stores/vocabulary';
import { toLocalDate } from 'src/utils/practice-dates';

const props = defineProps<{
  entry: DictionaryEntry;
}>();

const { t } = useI18n();
const vocabulary = useVocabularyStore();
const practicePreferences = usePracticePreferencesStore();

const mastered = computed(() => vocabulary.isMastered(props.entry.id));
const masteryIcon = computed(() => (mastered.value ? 'pi pi-check-circle' : 'pi pi-check'));
const masteryLabel = computed(() =>
  t(mastered.value ? 'practice.common.wordCard.known' : 'practice.common.wordCard.markKnown'),
);
/** "Applied to every word book" only once the local server has confirmed the change. */
const masteryHint = computed(() => {
  if (vocabulary.isMasteryPending(props.entry.id)) return t('practice.vocabulary.card.pendingHint');
  return t(
    mastered.value
      ? 'practice.vocabulary.card.knownHint'
      : 'practice.vocabulary.card.markKnownHint',
  );
});
const toggleMastered = () => vocabulary.setMastered(props.entry.id, !mastered.value);

// "Save word" lives on the local server only: its state is read when the card shows an entry.
const wordKey = computed(() => toWordKey(props.entry.headword));
const saved = ref(false);
const busy = ref(true);
const failureKey = ref('');
const savedIcon = computed(() => (saved.value ? 'pi pi-bookmark-fill' : 'pi pi-bookmark'));
const savedLabel = computed(() =>
  t(saved.value ? 'practice.common.wordCard.saved' : 'practice.common.wordCard.saveWord'),
);
let request = 0;

/** Runs one request for the saved state; only the newest request may change what is shown. */
async function track(load: () => Promise<boolean>): Promise<void> {
  const current = ++request;
  busy.value = true;
  failureKey.value = '';
  try {
    const value = await load();
    if (current === request) saved.value = value;
  } catch (error) {
    if (current === request) failureKey.value = practiceErrorKey(error);
  } finally {
    if (current === request) busy.value = false;
  }
}

const loadSaved = (key: string) =>
  track(async () => {
    const { states } = await PracticeApi.getWordStates([key]);
    return states.some((state) => state.wordKey === key && state.isFavorite);
  });
const toggleSaved = () =>
  track(async () => {
    const { state } = await PracticeApi.setFavorite({
      entryId: props.entry.id,
      favorite: !saved.value,
      addToReview: practicePreferences.preferences.review.addFavoritesToReview,
      localDate: toLocalDate(),
    });
    return state.isFavorite;
  });
watch(wordKey, (key) => void loadSaved(key), { immediate: true });
</script>

<template>
  <footer class="word-card__learning">
    <div class="word-card__actions">
      <button
        type="button"
        class="word-card__mastery"
        :class="{ 'is-active': mastered }"
        :aria-pressed="mastered"
        @click="toggleMastered"
      >
        <i :class="masteryIcon" aria-hidden="true" />
        {{ masteryLabel }}
      </button>
      <button
        type="button"
        class="word-card__favorite"
        :class="{ 'is-active': saved }"
        :aria-pressed="saved"
        :aria-busy="busy"
        :disabled="busy"
        @click="toggleSaved"
      >
        <i :class="savedIcon" aria-hidden="true" />
        {{ savedLabel }}
      </button>
    </div>
    <small class="word-card__learning-hint">{{ masteryHint }}</small>
    <p v-if="failureKey" class="word-card__alert" role="alert">{{ t(failureKey) }}</p>
    <p v-if="vocabulary.storageError" class="word-card__alert" role="alert">
      {{ t('practice.vocabulary.card.storageError') }}
    </p>
  </footer>
</template>

<style scoped>
.word-card__learning {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin-top: 1rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--white-opacity-10);
}
.word-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.word-card__actions button {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 2.25rem;
  padding: 0.5rem 0.8rem;
  border: 1px solid var(--ui-border);
  border-radius: 8px;
  color: var(--ui-accent);
  background: var(--white-opacity-5);
  cursor: pointer;
  font: inherit;
  font-size: 0.85rem;
}
.word-card__actions button:hover:not(:disabled),
.word-card__actions button.is-active {
  background: rgb(var(--ui-accent-rgb) / 15%);
}
.word-card__actions button.is-active {
  border-color: var(--ui-accent);
}
.word-card__actions button:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: 3px;
}
.word-card__actions button:disabled {
  cursor: progress;
  opacity: 0.6;
}
.word-card__learning-hint {
  color: var(--ui-muted);
  font-size: 0.75rem;
}
.word-card__alert {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.8rem;
}
</style>
