<script setup lang="ts">
/** Result of a finished vocabulary test: the estimated size, the score and the band chart. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { VocabTest } from 'src/models/practice-plan';
import { useVocabTestFormat } from 'src/pages/practice-page/vocab-test/useVocabTestFormat';
import VocabTestBandChart from './VocabTestBandChart.vue';

const props = defineProps<{ test: VocabTest }>();
const emit = defineEmits<{ back: [] }>();

const { t } = useI18n();
const { words, day } = useVocabTestFormat();

const estimate = computed(() => words(props.test.estimatedSize ?? 0));
const score = computed(() =>
  t('practice.test.result.score', {
    correct: props.test.correctCount,
    total: props.test.questionCount,
  }),
);
</script>

<template>
  <section class="vocab-test-result">
    <div class="vocab-test-result__summary">
      <h2 class="vocab-test-result__label">{{ t('practice.test.result.estimate') }}</h2>
      <p class="vocab-test-result__estimate">{{ estimate }}</p>
      <p class="vocab-test-result__meta">
        <span>{{ score }}</span>
        <span>{{ day(test.localDate) }}</span>
      </p>
      <Button
        icon="pi pi-arrow-left"
        :label="t('practice.test.result.back')"
        @click="emit('back')"
      />
    </div>
    <VocabTestBandChart :bands="test.bands" />
  </section>
</template>

<style scoped>
.vocab-test-result {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 1.25rem 2rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
}

.vocab-test-result__summary {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.4rem;
}

.vocab-test-result__label {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  font-weight: 600;
}

.vocab-test-result__estimate {
  margin: 0;
  color: var(--ui-accent);
  font-size: 2.4rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
}

.vocab-test-result__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  margin: 0 0 0.6rem;
  color: var(--ui-muted);
  font-size: 0.85rem;
}
</style>
