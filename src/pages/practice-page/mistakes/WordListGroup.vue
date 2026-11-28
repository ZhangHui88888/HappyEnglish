<script setup lang="ts">
/** A block of word rows under an optional heading ("Today · 12 words"). */
import { useI18n } from 'vue-i18n';
import type { LearnerWordItem } from 'src/models/practice';
import WordListRow from './WordListRow.vue';
import type { WordSelection } from './useWordSelection';

const props = withDefaults(
  defineProps<{
    items: readonly LearnerWordItem[];
    heading?: string | undefined;
    /** Without a selection the rows have no boxes. */
    selection?: WordSelection | undefined;
  }>(),
  { heading: '', selection: undefined },
);

defineSlots<{
  details(props: { item: LearnerWordItem }): unknown;
  actions(props: { item: LearnerWordItem }): unknown;
}>();

const { t } = useI18n();

const selectedOf = (item: LearnerWordItem): boolean | undefined =>
  props.selection?.isSelected(item.wordKey);
</script>

<template>
  <section class="word-list-group">
    <h3 v-if="heading" class="word-list-group__heading">
      {{ heading }}
      <span class="word-list-group__count">{{
        t('practice.common.units.words', { count: items.length })
      }}</span>
    </h3>
    <ul class="word-list-group__rows">
      <WordListRow
        v-for="item in items"
        :key="item.wordKey"
        :item="item"
        :selected="selectedOf(item)"
        @select="selection?.setSelected(item.wordKey, $event)"
      >
        <template #details><slot name="details" :item="item" /></template>
        <template #actions><slot name="actions" :item="item" /></template>
      </WordListRow>
    </ul>
  </section>
</template>

<style scoped>
.word-list-group__heading {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
  margin: 0 0 0.4rem;
  color: rgb(var(--ui-ink));
  font-size: 0.88rem;
  font-weight: 600;
}

.word-list-group__count {
  color: var(--ui-muted);
  font-size: 0.78rem;
  font-weight: 400;
}

.word-list-group__rows {
  margin: 0;
  padding: 0;
  overflow: hidden;
  list-style: none;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-card);
}
</style>
