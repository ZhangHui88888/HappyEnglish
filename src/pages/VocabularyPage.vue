<script setup lang="ts">
/**
 * Reading word list (`/vocabulary`): the IELTS words the reader highlights, split into words to
 * learn and words marked as known, with search and paging. Mastery is kept by the vocabulary
 * store (synchronised with the local server).
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { LearningApi } from 'src/services/learning-api';
import { useVocabularyStore } from 'src/stores/vocabulary';
import VocabularyHighlightOption from './vocabulary-page/VocabularyHighlightOption.vue';
import VocabularySummary from './vocabulary-page/VocabularySummary.vue';
import VocabularyToolbar from './vocabulary-page/VocabularyToolbar.vue';
import VocabularyWordList from './vocabulary-page/VocabularyWordList.vue';
import { useVocabularyFilter } from './vocabulary-page/useVocabularyFilter';

const { t } = useI18n();
const vocabulary = useVocabularyStore();
const { data, loading, error, reload } = useAsyncResource(() => LearningApi.getIeltsVocabulary());

const entries = computed(() => data.value?.entries ?? []);
const masteredCount = computed(
  () => entries.value.filter((entry) => vocabulary.isMastered(entry.id)).length,
);
const { group, query, page, pages, matches, visible } = useVocabularyFilter(() => entries.value);

const emptyText = computed(() => {
  if (query.value) return t('practice.common.states.noResults');
  return t(
    group.value === 'mastered'
      ? 'practice.vocabulary.page.empty.mastered'
      : 'practice.vocabulary.page.empty.learning',
  );
});
</script>

<template>
  <div class="vocabulary-page">
    <VocabularySummary :total="entries.length" :mastered="masteredCount" />
    <VocabularyHighlightOption :total="entries.length" />
    <p v-if="vocabulary.storageError" class="vocabulary-page__alert" role="alert">
      {{ t('practice.vocabulary.card.storageError') }}
    </p>
    <VocabularyToolbar
      v-model:group="group"
      v-model:query="query"
      :learning="entries.length - masteredCount"
      :mastered="masteredCount"
    />
    <PracticeAsyncState
      :loading="loading"
      :error="error"
      :empty="matches.length === 0"
      :empty-text="emptyText"
      @retry="reload"
    >
      <template v-if="query" #empty-action>
        <Button
          icon="pi pi-times"
          text
          :label="t('practice.vocabulary.page.clearSearch')"
          @click="query = ''"
        />
      </template>
      <VocabularyWordList
        v-model:page="page"
        :entries="visible"
        :group="group"
        :pages="pages"
        :count="matches.length"
      />
    </PracticeAsyncState>
    <p class="vocabulary-page__footnote">
      <i class="pi pi-info-circle" aria-hidden="true" />
      {{ t('practice.vocabulary.page.footnote') }}
    </p>
  </div>
</template>

<style scoped src="./vocabulary-page.css"></style>
