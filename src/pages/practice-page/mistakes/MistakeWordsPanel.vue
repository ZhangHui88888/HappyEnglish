<script setup lang="ts">
/**
 * Words tab of the mistake book: filters, mistakes grouped by the day of the last mistake,
 * and the actions on the selection — or on every matching word when nothing is selected.
 */
import { computed, reactive, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { PracticeApi } from 'src/services/practice-api';
import MistakeFilterBar from './MistakeFilterBar.vue';
import MistakeWordDetails from './MistakeWordDetails.vue';
import WordListBody from './WordListBody.vue';
import WordListEmpty from './WordListEmpty.vue';
import { emptyMistakeFilters, mistakeQuery, type MistakeFilters } from './mistake-filters';
import { useListAction } from './useListAction';
import { usePagedWords } from './usePagedWords';
import { useWordListLabels } from './useWordListLabels';
import { useWordSelection } from './useWordSelection';
import { groupByDate } from './word-list-format';

const SESSION_MAX = PRACTICE_LIMITS.selectionWordKeys;

const { t } = useI18n();
const { openView, openTyping, startWordSession } = usePracticeNavigation();
const { dayHeading } = useWordListLabels();

const filters = reactive<MistakeFilters>(emptyMistakeFilters());
const query = computed(() => mistakeQuery(filters));
const filtered = computed(() => Object.keys(query.value).length > 0);

const mistakes = usePagedWords((page, pageSize) =>
  PracticeApi.listErrorWords({ ...query.value, page, pageSize }),
);
const selection = useWordSelection(mistakes);
const action = useListAction();

const groups = computed(() =>
  groupByDate(mistakes.items).map(({ date, items }) => ({
    key: date,
    heading: dayHeading(date),
    items,
  })),
);

const practiceAllLabel = computed(() =>
  t('practice.mistakes.words.practiceAll', { count: Math.min(mistakes.total, SESSION_MAX) }),
);
const capHint = computed(() =>
  selection.keys.length === 0 && mistakes.total > SESSION_MAX
    ? t('practice.mistakes.words.practiceCap', { max: SESSION_MAX })
    : '',
);

watch(
  () => JSON.stringify(query.value),
  () => {
    selection.clear();
    void mistakes.reload();
  },
);

function patchFilters(patch: Partial<MistakeFilters>): void {
  Object.assign(filters, patch);
}

function resetFilters(): void {
  Object.assign(filters, emptyMistakeFilters());
}

/** The selected words, or every word matching the filters (the server takes the newest 500). */
function practice(): void {
  const wordKeys = [...selection.keys];
  const errorFilter = query.value;
  void action.run('practice', async () => {
    await startWordSession(
      wordKeys.length > 0 ? { kind: 'errors', wordKeys } : { kind: 'errors', errorFilter },
    );
    return '';
  });
}

function askRemove(): void {
  const wordKeys = [...selection.keys];
  action.confirmRun(
    {
      header: t('practice.mistakes.words.removeHeader'),
      message: t('practice.mistakes.words.removeMessage', { count: wordKeys.length }),
      acceptLabel: t('practice.common.actions.remove'),
    },
    'remove',
    async () => {
      const { removed } = await PracticeApi.removeErrorWords(wordKeys);
      mistakes.discard(wordKeys);
      selection.clear();
      return t('practice.mistakes.words.removed', { count: removed });
    },
  );
}
</script>

<template>
  <div class="mistake-words-panel">
    <MistakeFilterBar :filters="filters" @patch="patchFilters" @reset="resetFilters" />
    <WordListBody
      :list="mistakes"
      :action="action"
      :groups="groups"
      :selection="selection"
      :practice-all-label="practiceAllLabel"
      :hint="capHint"
      @practice="practice"
      @remove="askRemove"
    >
      <template #empty>
        <WordListEmpty
          v-if="filtered"
          icon="pi-filter-slash"
          :text="t('practice.common.states.noResults')"
        >
          <Button
            icon="pi pi-filter-slash"
            text
            :label="t('practice.mistakes.filters.clear')"
            @click="resetFilters"
          />
        </WordListEmpty>
        <WordListEmpty v-else icon="pi-check-circle" :text="t('practice.mistakes.words.empty')">
          <Button
            icon="pi pi-book"
            :label="t('practice.mistakes.words.browseBooks')"
            @click="openView('books')"
          />
        </WordListEmpty>
      </template>
      <template #extra-actions>
        <Button
          icon="pi pi-desktop"
          size="small"
          text
          :label="t('practice.mistakes.words.typing')"
          @click="openTyping({ source: 'errors', mode: 'normal' })"
        />
      </template>
      <template #details="{ item }"><MistakeWordDetails :item="item" /></template>
    </WordListBody>
  </div>
</template>

<style scoped>
.mistake-words-panel {
  display: grid;
  gap: 1rem;
  min-width: 0;
}
</style>
