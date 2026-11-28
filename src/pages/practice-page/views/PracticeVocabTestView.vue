<script setup lang="ts">
/**
 * Vocabulary size test overview (`/practice/vocab-test`): the listening and the reading test
 * with their latest estimates, unfinished tests to resume, how the estimate works, and the
 * finished tests.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import VocabTestExplainer from '../vocab-test/VocabTestExplainer.vue';
import VocabTestHistory from '../vocab-test/VocabTestHistory.vue';
import VocabTestKindCard from '../vocab-test/VocabTestKindCard.vue';
import { useVocabTestOverview } from '../vocab-test/useVocabTestOverview';

const { t } = useI18n();
const { lists, cards, start, open, restart } = useVocabTestOverview();
const { data, loading, error, reload } = lists;

const finished = computed(() => data.value?.finished ?? []);
</script>

<template>
  <div class="practice-vocab-test-view">
    <PracticeAsyncState :loading="loading" :error="error" @retry="reload">
      <div class="practice-vocab-test-view__kinds">
        <VocabTestKindCard
          v-for="card in cards"
          :key="card.kind"
          :card="card"
          @start="start(card.kind)"
          @resume="open"
          @restart="restart(card)"
        />
      </div>
      <VocabTestExplainer />
      <section class="practice-vocab-test-view__history">
        <PracticeSectionHeader :title="t('practice.test.history.title')" />
        <VocabTestHistory :tests="finished" @open="open" />
      </section>
    </PracticeAsyncState>
  </div>
</template>

<style scoped>
.practice-vocab-test-view {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  min-width: 0;
}

/* The state block renders its content without a wrapper: these are flex items of the view. */
.practice-vocab-test-view__kinds {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  gap: 1rem;
}

.practice-vocab-test-view__history {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
</style>
