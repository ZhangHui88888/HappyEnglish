<script setup lang="ts">
/** Finished vocabulary tests, newest first; a row opens the test's result. */
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import type { VocabTest } from 'src/models/practice-plan';
import { useVocabTestFormat } from './useVocabTestFormat';

defineProps<{ tests: readonly VocabTest[] }>();
const emit = defineEmits<{ open: [testId: number] }>();

const { t } = useI18n();
const { kindLabel, words, day } = useVocabTestFormat();
</script>

<template>
  <PracticeAsyncState
    :loading="false"
    :empty="tests.length === 0"
    :empty-text="t('practice.test.history.empty')"
  >
    <ul class="vocab-test-history">
      <li v-for="test in tests" :key="test.id">
        <button type="button" class="vocab-test-history__row" @click="emit('open', test.id)">
          <span class="vocab-test-history__date">{{ day(test.localDate) }}</span>
          <span class="vocab-test-history__kind">{{ kindLabel(test.kind) }}</span>
          <strong class="vocab-test-history__estimate">{{ words(test.estimatedSize ?? 0) }}</strong>
          <span class="vocab-test-history__score">
            {{
              t('practice.test.history.score', {
                correct: test.correctCount,
                total: test.questionCount,
              })
            }}
          </span>
          <i class="pi pi-angle-right vocab-test-history__go" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </PracticeAsyncState>
</template>

<style scoped>
.vocab-test-history {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
  container-type: inline-size;
}

.vocab-test-history__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  grid-template-areas:
    'kind estimate go'
    'date score go';
  align-items: center;
  gap: 0.15rem 0.75rem;
  width: 100%;
  padding: 0.65rem 0.85rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 140ms ease;
}

.vocab-test-history__row:hover {
  background: var(--white-opacity-4);
}

.vocab-test-history__date {
  grid-area: date;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.vocab-test-history__kind {
  grid-area: kind;
  min-width: 0;
  overflow: hidden;
  font-size: 0.92rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vocab-test-history__estimate {
  grid-area: estimate;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.vocab-test-history__score {
  grid-area: score;
  color: var(--ui-muted);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.vocab-test-history__go {
  grid-area: go;
  color: var(--ui-muted);
}

@container (min-width: 36rem) {
  .vocab-test-history__row {
    grid-template-columns: 9rem minmax(0, 1fr) auto 8rem auto;
    grid-template-areas: 'date kind estimate score go';
  }
}

@media (prefers-reduced-motion: reduce) {
  .vocab-test-history__row {
    transition: none;
  }
}
</style>
