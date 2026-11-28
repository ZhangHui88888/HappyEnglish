<script setup lang="ts">
/**
 * Sentence mistakes (mounted by the mistake-book view): sentences whose last dictation was not
 * perfect, across all materials. Selected ones can be removed; "practise these" opens sentence
 * dictation over all of them.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Paginator, { type PageState } from 'primevue/paginator';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { practiceErrorKey } from 'src/services/practice-error';
import ListeningInlineMessage from './ListeningInlineMessage.vue';
import SentenceMistakeRow from './SentenceMistakeRow.vue';
import { SENTENCE_MISTAKES_PAGE_SIZE, useSentenceMistakes } from './useSentenceMistakes';

const { t } = useI18n();
const { openListening } = usePracticeNavigation();
const {
  items,
  total,
  first,
  initialLoading,
  error,
  reload,
  goToPage,
  selected,
  allSelected,
  toggle,
  toggleAll,
  removed,
  removeError,
  clearNotice,
  askRemove,
} = useSentenceMistakes();

const notice = computed(() => {
  if (removeError.value !== undefined) {
    return { tone: 'danger' as const, text: t(practiceErrorKey(removeError.value)) };
  }
  return removed.value === undefined
    ? undefined
    : {
        tone: 'success' as const,
        text: t('practice.listening.mistakes.removed', { count: removed.value }),
      };
});
const removeLabel = computed(() =>
  t('practice.listening.mistakes.removeSelected', { count: selected.value.length }),
);
const showPaginator = computed(() => total.value > SENTENCE_MISTAKES_PAGE_SIZE);

const practiceAll = (): void => {
  openListening({ mode: 'dictation', scope: 'errors' });
};

const changePage = (state: PageState): void => {
  goToPage(state.page + 1);
};
</script>

<template>
  <section class="sentence-mistakes">
    <PracticeSectionHeader
      :title="t('practice.listening.mistakes.title')"
      :subtitle="t('practice.listening.mistakes.subtitle')"
    >
      <template #actions>
        <Button
          size="small"
          icon="pi pi-trash"
          severity="secondary"
          outlined
          :label="removeLabel"
          :disabled="selected.length === 0"
          @click="askRemove"
        />
        <Button
          size="small"
          icon="pi pi-pencil"
          :label="t('practice.listening.mistakes.practiceAll')"
          :disabled="total === 0"
          @click="practiceAll"
        />
      </template>
    </PracticeSectionHeader>

    <ListeningInlineMessage
      v-if="notice"
      :tone="notice.tone"
      :text="notice.text"
      @dismiss="clearNotice"
    />

    <PracticeAsyncState
      :loading="initialLoading"
      :error="error"
      :empty="total === 0"
      :empty-text="t('practice.listening.mistakes.empty')"
      @retry="reload"
    >
      <div class="sentence-mistakes__toolbar">
        <label class="sentence-mistakes__select-all">
          <Checkbox :model-value="allSelected" binary @update:model-value="toggleAll" />
          <span>{{ t('practice.listening.mistakes.selectAll') }}</span>
        </label>
        <span class="sentence-mistakes__total">
          {{ t('practice.common.units.sentences', { count: total }) }}
        </span>
      </div>
      <ul class="sentence-mistakes__list">
        <SentenceMistakeRow
          v-for="item in items"
          :key="item.id"
          :item="item"
          :selected="selected.includes(item.id)"
          @toggle="toggle(item.id)"
        />
      </ul>
      <Paginator
        v-if="showPaginator"
        :first="first"
        :rows="SENTENCE_MISTAKES_PAGE_SIZE"
        :total-records="total"
        @page="changePage"
      />
    </PracticeAsyncState>
  </section>
</template>

<style scoped>
.sentence-mistakes {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  min-width: 0;
}

.sentence-mistakes__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin-bottom: 0.6rem;
}

.sentence-mistakes__select-all {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: rgb(var(--ui-ink));
  font-size: 0.85rem;
  cursor: pointer;
}

.sentence-mistakes__total {
  color: var(--ui-muted);
  font-size: 0.82rem;
}

.sentence-mistakes__list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0 0 0.6rem;
  padding: 0;
  list-style: none;
}
</style>
