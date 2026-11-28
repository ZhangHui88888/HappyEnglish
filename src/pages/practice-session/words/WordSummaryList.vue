<script setup lang="ts">
/** A titled list of words in the session summary (wrong, skipped, marked known). */
import PracticeSpeakButton from 'src/components/practice/PracticeSpeakButton.vue';
import PracticeWordRow from 'src/components/practice/PracticeWordRow.vue';
import type { PracticeWord } from 'src/models/practice';
import { phoneticOf } from 'src/pages/practice-page/mistakes/word-list-format';
import { useReaderStore } from 'src/stores/reader';

defineProps<{
  title: string;
  items: ReadonlyArray<{ word: PracticeWord; detail: string }>;
}>();

const reader = useReaderStore();
</script>

<template>
  <section class="word-summary-list">
    <h3 class="word-summary-list__title">{{ title }}</h3>
    <ul class="word-summary-list__items">
      <li v-for="item in items" :key="item.word.wordKey" class="word-summary-list__item">
        <PracticeWordRow
          :headword="item.word.headword"
          :phonetic="phoneticOf(item.word, reader.wordPronunciation)"
          :meaning="item.word.shortDefinition?.text ?? ''"
        >
          <template #actions>
            <PracticeSpeakButton :text="item.word.headword" />
          </template>
        </PracticeWordRow>
        <p v-if="item.detail" class="word-summary-list__detail">{{ item.detail }}</p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.word-summary-list {
  width: 100%;
}

.word-summary-list__title {
  margin: 0 0 0.35rem;
  color: var(--ui-muted);
  font-size: 0.85rem;
  font-weight: 600;
}

.word-summary-list__items {
  margin: 0;
  padding: 0;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--ui-card);
  list-style: none;
}

.word-summary-list__item + .word-summary-list__item {
  border-top: 1px solid var(--ui-border);
}

.word-summary-list__detail {
  margin: -0.25rem 0 0;
  padding: 0 0.75rem 0.5rem;
  color: var(--color-danger);
  font-size: 0.8rem;
}
</style>
