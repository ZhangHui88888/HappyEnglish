<script setup lang="ts">
/** How the vocabulary size is estimated: bands, sampling, scoring, and why not to guess. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import { useVocabTestFormat } from './useVocabTestFormat';
import {
  VOCAB_TEST_BAND_COUNT,
  VOCAB_TEST_BAND_SIZE,
  VOCAB_TEST_WORDS_PER_BAND,
} from './vocab-test-scale';

const { t } = useI18n();
const { count } = useVocabTestFormat();

const points = computed(() => {
  const numbers = {
    words: count(VOCAB_TEST_BAND_COUNT * VOCAB_TEST_BAND_SIZE),
    bands: count(VOCAB_TEST_BAND_COUNT),
    size: count(VOCAB_TEST_BAND_SIZE),
    perBand: count(VOCAB_TEST_WORDS_PER_BAND),
    questions: count(VOCAB_TEST_BAND_COUNT * VOCAB_TEST_WORDS_PER_BAND),
  };
  return [
    t('practice.test.explainer.sample', numbers),
    t('practice.test.explainer.score', { size: numbers.size }),
    t('practice.test.explainer.kinds'),
    t('practice.test.explainer.honest'),
  ];
});
</script>

<template>
  <section class="vocab-test-explainer">
    <PracticeSectionHeader :title="t('practice.test.explainer.title')" />
    <ul class="vocab-test-explainer__points">
      <li v-for="point in points" :key="point">{{ point }}</li>
    </ul>
  </section>
</template>

<style scoped>
.vocab-test-explainer {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1.1rem 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-panel);
}

.vocab-test-explainer__points {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding-left: 1.1rem;
  color: var(--ui-muted);
  font-size: 0.88rem;
  line-height: 1.6;
}
</style>
