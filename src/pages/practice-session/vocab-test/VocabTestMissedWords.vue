<script setup lang="ts">
/**
 * The words a test found unknown, each with its meaning and pronunciation, one button that
 * saves them all to the saved words and one that discards the list. The server returns them
 * with the finish response only; the run keeps a copy until they are saved or discarded.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import PracticeSpeakButton from 'src/components/practice/PracticeSpeakButton.vue';
import PracticeWordRow from 'src/components/practice/PracticeWordRow.vue';
import { practiceErrorKey } from 'src/services/practice-error';
import type { VocabTestMissedWord } from './vocab-test-missed';

const props = defineProps<{
  words: readonly VocabTestMissedWord[];
  /** Headwords saved so far. */
  saved: ReadonlySet<string>;
  saving: boolean;
  error?: unknown;
}>();
const emit = defineEmits<{ save: []; dismiss: [] }>();

const { t } = useI18n();

const total = computed(() => props.words.length);
const savedCount = computed(
  () => props.words.filter((word) => props.saved.has(word.headword)).length,
);
const allSaved = computed(() => total.value > 0 && savedCount.value === total.value);

const status = computed(() => {
  if (props.saving) {
    return t('practice.test.result.saving', { done: savedCount.value, total: total.value });
  }
  if (allSaved.value) return t('practice.test.result.allSaved', { count: total.value });
  return savedCount.value > 0
    ? t('practice.test.result.partlySaved', { saved: savedCount.value, total: total.value })
    : '';
});

const errorText = computed(() =>
  props.error === undefined || props.error === null ? '' : t(practiceErrorKey(props.error)),
);
</script>

<template>
  <section class="vocab-test-missed">
    <PracticeSectionHeader
      :title="t('practice.test.result.missedTitle')"
      :subtitle="t('practice.common.units.words', { count: total })"
    >
      <template v-if="total > 0" #actions>
        <div class="vocab-test-missed__actions">
          <Button
            v-if="!allSaved"
            icon="pi pi-times"
            :label="t('practice.test.result.dismiss')"
            severity="secondary"
            text
            :disabled="saving"
            @click="emit('dismiss')"
          />
          <Button
            icon="pi pi-bookmark"
            :label="t('practice.test.result.saveAll')"
            :loading="saving"
            :disabled="saving || allSaved"
            @click="emit('save')"
          />
        </div>
      </template>
    </PracticeSectionHeader>
    <p v-if="status" class="vocab-test-missed__status" role="status">{{ status }}</p>
    <p v-if="errorText" class="vocab-test-missed__error" role="alert">{{ errorText }}</p>
    <ul v-if="total > 0" class="vocab-test-missed__list">
      <li v-for="(word, index) in words" :key="index">
        <PracticeWordRow :headword="word.headword" :meaning="word.meaning">
          <template #actions>
            <i
              v-if="saved.has(word.headword)"
              class="pi pi-bookmark-fill vocab-test-missed__saved"
              role="img"
              :aria-label="t('practice.common.wordCard.saved')"
            />
            <PracticeSpeakButton
              :text="word.headword"
              :label="t('practice.test.result.playWord', { word: word.headword })"
            />
          </template>
        </PracticeWordRow>
      </li>
    </ul>
    <p v-else class="vocab-test-missed__none">{{ t('practice.test.result.noMissed') }}</p>
  </section>
</template>

<style scoped>
.vocab-test-missed {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.vocab-test-missed__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
}

.vocab-test-missed__status,
.vocab-test-missed__none {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.5;
}

.vocab-test-missed__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.85rem;
  line-height: 1.5;
}

.vocab-test-missed__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
  gap: 0.25rem 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.vocab-test-missed__list li {
  min-width: 0;
  border-bottom: 1px solid var(--ui-border);
}

.vocab-test-missed__saved {
  color: var(--ui-accent);
  font-size: 0.85rem;
}
</style>
