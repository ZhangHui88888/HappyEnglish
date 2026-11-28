<script setup lang="ts">
/**
 * One word of a learner list: optional selection box, spelling with IPA and meaning, a play
 * button and the row's own actions, and a line of details below (when the slot has any).
 */
import { useI18n } from 'vue-i18n';
import PracticeSpeakButton from 'src/components/practice/PracticeSpeakButton.vue';
import PracticeWordRow from 'src/components/practice/PracticeWordRow.vue';
import type { LearnerWordItem } from 'src/models/practice';
import WordCheckbox from './WordCheckbox.vue';
import { useWordListLabels } from './useWordListLabels';

withDefaults(
  defineProps<{
    item: LearnerWordItem;
    /** `undefined` = the list has no selection, so the row has no box. */
    selected?: boolean | undefined;
  }>(),
  { selected: undefined },
);

const emit = defineEmits<{ select: [selected: boolean] }>();

const { t } = useI18n();
const labels = useWordListLabels();
</script>

<template>
  <li class="word-list-row" :class="{ 'word-list-row--selected': selected }">
    <WordCheckbox
      v-if="selected !== undefined"
      class="word-list-row__check"
      :checked="selected"
      :label="t('practice.mistakes.list.selectWord', { word: item.headword })"
      @change="emit('select', $event)"
    />
    <div class="word-list-row__body">
      <PracticeWordRow
        :headword="item.headword"
        :phonetic="labels.phonetic(item)"
        :meaning="labels.meaning(item)"
      >
        <template #actions>
          <PracticeSpeakButton :text="item.headword" />
          <slot name="actions" />
        </template>
      </PracticeWordRow>
      <div class="word-list-row__details"><slot name="details" /></div>
    </div>
  </li>
</template>

<style scoped>
.word-list-row {
  display: flex;
  align-items: flex-start;
  gap: 0.25rem;
  padding: 0.35rem 0.5rem 0.45rem 0.85rem;
  border-top: 1px solid var(--ui-border);
}

.word-list-row:first-child {
  border-top: 0;
}

.word-list-row--selected {
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.word-list-row__check {
  margin-top: 0.75rem;
}

.word-list-row__body {
  flex: 1 1 auto;
  min-width: 0;
}

.word-list-row__details {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.75rem;
  padding: 0 0.75rem;
  color: var(--ui-muted);
  font-size: 0.8rem;
  line-height: 1.5;
}

.word-list-row__details:empty {
  display: none;
}
</style>
