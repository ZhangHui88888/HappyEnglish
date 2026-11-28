<script setup lang="ts">
/**
 * Body of a learner word list, shared by the mistake book, saved words and the mastery list:
 * loading / error state of the first page, the empty state (slot `empty`), the selection
 * toolbar (only with a `selection`), inline feedback, the row groups and "load more".
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { LearnerWordItem } from 'src/models/practice';
import ListFeedback from './ListFeedback.vue';
import WordListGroup from './WordListGroup.vue';
import WordListMore from './WordListMore.vue';
import WordSelectionBar from './WordSelectionBar.vue';
import type { ListAction } from './useListAction';
import type { PagedWords } from './usePagedWords';
import type { WordSelection } from './useWordSelection';
import type { WordListGroupData } from './word-list-format';

const props = withDefaults(
  defineProps<{
    list: PagedWords;
    action: ListAction;
    groups: readonly WordListGroupData[];
    selection?: WordSelection | undefined;
    /** Label of the practice button while nothing is selected (lists with a selection). */
    practiceAllLabel?: string | undefined;
    /** An extra line of the list's own (shown with the limit hints). */
    hint?: string | undefined;
  }>(),
  { selection: undefined, practiceAllLabel: '', hint: '' },
);

const emit = defineEmits<{ practice: []; remove: [] }>();

defineSlots<{
  empty(): unknown;
  'extra-actions'(): unknown;
  details(props: { item: LearnerWordItem }): unknown;
  'row-actions'(props: { item: LearnerWordItem }): unknown;
}>();

const { t } = useI18n();

const hints = computed(() => {
  const count = props.selection?.keys.length ?? 0;
  const sessionMax = PRACTICE_LIMITS.selectionWordKeys;
  const { min, max } = PRACTICE_LIMITS.storyPromptWords;
  const outsideStory = count > 0 && (count < min || count > max);
  return [
    count > sessionMax
      ? t('practice.mistakes.list.selectionLimit', { max: sessionMax, count })
      : '',
    outsideStory ? t('practice.mistakes.list.storyRange', { min, max, count }) : '',
    props.hint,
  ].filter((line) => line !== '');
});
</script>

<template>
  <PracticeAsyncState :loading="list.loading" :error="list.error" @retry="list.reload()">
    <div class="word-list-body">
      <WordSelectionBar
        v-if="selection && list.items.length > 0"
        :selection="selection"
        :action="action"
        :practice-all-label="practiceAllLabel"
        @practice="emit('practice')"
        @remove="emit('remove')"
      >
        <slot name="extra-actions" />
      </WordSelectionBar>
      <!-- Outside the empty state: removing the last rows still says what happened. -->
      <ListFeedback :action="action" :hints="hints" />
      <slot v-if="list.items.length === 0" name="empty" />
      <template v-else>
        <WordListGroup
          v-for="group in groups"
          :key="group.key"
          :items="group.items"
          :heading="group.heading"
          :selection="selection"
        >
          <template #details="{ item }"><slot name="details" :item="item" /></template>
          <template #actions="{ item }"><slot name="row-actions" :item="item" /></template>
        </WordListGroup>
        <WordListMore :list="list" />
      </template>
    </div>
  </PracticeAsyncState>
</template>

<style scoped>
.word-list-body {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  min-width: 0;
}
</style>
