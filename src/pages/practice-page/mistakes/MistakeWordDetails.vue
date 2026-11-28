<script setup lang="ts">
/** Details line of a mistake: what was typed (struck through), how often wrong, where and how. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { LearnerWordItem } from 'src/models/practice';

const props = defineProps<{ item: LearnerWordItem }>();

const { t } = useI18n();
const { bookTitle, chapterTitle, modeLabel } = usePracticeLabels();

const source = computed(() => {
  const { lastWrongBook, lastWrongChapter } = props.item;
  const parts = [
    lastWrongBook ? bookTitle(lastWrongBook) : '',
    lastWrongChapter ? chapterTitle(lastWrongChapter) : '',
  ];
  return parts.filter((part) => part !== '').join(' · ');
});

const facts = computed(() =>
  [
    t('practice.mistakes.words.wrongCount', { count: props.item.state.wrongCount }),
    props.item.lastWrongMode ? modeLabel(props.item.lastWrongMode) : '',
    source.value,
  ].filter((fact) => fact !== ''),
);
</script>

<template>
  <span v-if="item.lastWrongInput" class="mistake-word-details__typed">
    <span class="sr-only">{{ t('practice.common.labels.yourAnswer') }}</span>
    <s lang="en">{{ item.lastWrongInput }}</s>
  </span>
  <span v-for="fact in facts" :key="fact">{{ fact }}</span>
</template>

<style scoped>
/*
 * Ink text on a danger tint with a danger strike line: the danger colour as small text stays
 * below 4.5:1 on the moonlit rows (4.43:1).
 */
.mistake-word-details__typed s {
  padding: 0 0.3rem;
  border-radius: 4px;
  background: var(--color-danger-opacity-15);
  color: rgb(var(--ui-ink));
  font-weight: 600;
  text-decoration-color: var(--color-danger);
  text-decoration-thickness: 2px;
}
</style>
