<script setup lang="ts">
/**
 * One tab of the mastery list. Long-term words can be un-marked (after a confirmation); the
 * counts of both levels are passed up after every load and change.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { LearnerWordItem, MasteryLevel } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { useVocabularyStore } from 'src/stores/vocabulary';
import WordListBody from '../mistakes/WordListBody.vue';
import WordListEmpty from '../mistakes/WordListEmpty.vue';
import WordSearchField from '../mistakes/WordSearchField.vue';
import { useListAction } from '../mistakes/useListAction';
import { usePagedWords } from '../mistakes/usePagedWords';
import { useWordListLabels } from '../mistakes/useWordListLabels';

type MasteryCounts = Record<MasteryLevel, number>;

const props = defineProps<{ level: MasteryLevel }>();

const emit = defineEmits<{ counts: [counts: MasteryCounts] }>();

const { t } = useI18n();
const { dateOf } = useWordListLabels();
const vocabulary = useVocabularyStore();

const search = ref('');
let counts: MasteryCounts | undefined;

function reportCounts(next: MasteryCounts): void {
  counts = next;
  emit('counts', next);
}

const entries = usePagedWords(async (page, pageSize) => {
  const result = await PracticeApi.listMastery(props.level, {
    ...(search.value ? { q: search.value } : {}),
    page,
    pageSize,
  });
  reportCounts(result.counts);
  return result;
});
const action = useListAction();
const groups = computed(() => [{ key: props.level, items: entries.items }]);
const longTerm = computed(() => props.level === 'mastered');

const emptyText = computed(() => {
  if (search.value) return t('practice.common.states.noResults');
  return longTerm.value
    ? t('practice.mistakes.mastery.emptyMastered')
    : t('practice.mistakes.mastery.emptyFamiliar');
});

watch(search, () => {
  void entries.reload();
});

function detailOf(item: LearnerWordItem): string {
  if (!longTerm.value) return t('practice.mistakes.mastery.streak', { count: item.state.streak });
  return item.masteredAt
    ? t('practice.mistakes.mastery.masteredOn', { date: dateOf(item.masteredAt) })
    : '';
}

async function unmark(item: LearnerWordItem): Promise<string> {
  await PracticeApi.setMastery({ wordKey: item.wordKey, mastered: false });
  // The reader keeps its own copy of the known words: mirror the change (without sending it
  // again), so the word is highlighted again without waiting for the next start of the app.
  if (item.entryId !== undefined) vocabulary.applyServerMastery([item.entryId], false);
  entries.discard([item.wordKey]);
  if (counts) reportCounts({ ...counts, mastered: Math.max(0, counts.mastered - 1) });
  return t('practice.mistakes.mastery.unmarked', { word: item.headword });
}

function askUnmark(item: LearnerWordItem): void {
  action.confirmRun(
    {
      header: t('practice.mistakes.mastery.unmark'),
      message: t('practice.mistakes.mastery.unmarkMessage', { word: item.headword }),
      acceptLabel: t('practice.mistakes.mastery.unmark'),
    },
    'unmark',
    () => unmark(item),
  );
}
</script>

<template>
  <div class="mastery-word-list">
    <WordSearchField v-model="search" :label="t('practice.mistakes.list.search')" />
    <WordListBody :list="entries" :action="action" :groups="groups">
      <template #empty>
        <WordListEmpty :icon="search ? 'pi-search' : 'pi-verified'" :text="emptyText" />
      </template>
      <template #details="{ item }">{{ detailOf(item) }}</template>
      <template #row-actions="{ item }">
        <Button
          v-if="longTerm"
          v-tooltip.top="t('practice.mistakes.mastery.unmark')"
          icon="pi pi-undo"
          size="small"
          text
          rounded
          :aria-label="t('practice.mistakes.mastery.unmarkLabel', { word: item.headword })"
          :disabled="action.busy"
          @click="askUnmark(item)"
        />
      </template>
    </WordListBody>
  </div>
</template>

<style scoped>
.mastery-word-list {
  display: grid;
  gap: 0.8rem;
  min-width: 0;
}
</style>
