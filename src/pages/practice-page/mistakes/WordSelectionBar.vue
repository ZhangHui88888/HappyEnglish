<script setup lang="ts">
/**
 * Toolbar of a selectable word list: "select all", what is selected, and the actions on the
 * selection (practice — everything when nothing is selected —, remove, AI story) plus the
 * list's extra actions from the default slot.
 */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import WordCheckbox from './WordCheckbox.vue';
import type { ListAction } from './useListAction';
import type { WordSelection } from './useWordSelection';

const props = defineProps<{
  selection: WordSelection;
  action: ListAction;
  /** Label of the practice button while nothing is selected. */
  practiceAllLabel: string;
}>();

const emit = defineEmits<{ practice: []; remove: [] }>();

const { t } = useI18n();
const { openView } = usePracticeNavigation();
const inputId = useId();
const STORY_WORDS = PRACTICE_LIMITS.storyPromptWords;

const count = computed(() => props.selection.keys.length);

const status = computed(() =>
  count.value === 0
    ? t('practice.mistakes.list.idle', { min: STORY_WORDS.min, max: STORY_WORDS.max })
    : t('practice.mistakes.list.selected', { count: count.value }),
);

const practiceLabel = computed(() =>
  count.value === 0
    ? props.practiceAllLabel
    : t('practice.mistakes.list.practiceSelected', { count: count.value }),
);

const canRemove = computed(() => count.value > 0 && !props.selection.tooMany);
/** The story view needs `storyPromptWords` words; the list explains a selection outside it. */
const canWriteStory = computed(
  () => count.value >= STORY_WORDS.min && count.value <= STORY_WORDS.max,
);

function openStory(): void {
  openView('stories', { words: props.selection.keys.join(',') });
}
</script>

<template>
  <div class="word-selection-bar">
    <div class="word-selection-bar__select">
      <WordCheckbox
        :checked="selection.allSelected"
        :indeterminate="selection.someSelected"
        :label="t('practice.mistakes.list.selectAll')"
        :input-id="inputId"
        @change="selection.toggleAll()"
      />
      <label class="word-selection-bar__label" :for="inputId">{{
        t('practice.mistakes.list.selectAll')
      }}</label>
      <span class="word-selection-bar__status" aria-live="polite">{{ status }}</span>
    </div>
    <div class="word-selection-bar__actions">
      <Button
        icon="pi pi-play"
        size="small"
        :label="practiceLabel"
        :loading="action.running === 'practice'"
        :disabled="action.busy || selection.tooMany"
        @click="emit('practice')"
      />
      <Button
        icon="pi pi-trash"
        size="small"
        text
        :label="t('practice.mistakes.list.remove', { count })"
        :disabled="action.busy || !canRemove"
        @click="emit('remove')"
      />
      <Button
        icon="pi pi-sparkles"
        size="small"
        text
        :label="t('practice.mistakes.list.story')"
        :disabled="!canWriteStory"
        @click="openStory"
      />
      <slot />
    </div>
  </div>
</template>

<style scoped>
.word-selection-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem 1rem;
  padding: 0.6rem 0.85rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-panel);
}

.word-selection-bar__select {
  display: flex;
  flex: 1 1 16rem;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.6rem;
  min-width: 0;
}

.word-selection-bar__label {
  color: rgb(var(--ui-ink));
  font-size: 0.88rem;
  cursor: pointer;
}

.word-selection-bar__status {
  color: var(--ui-muted);
  font-size: 0.82rem;
  line-height: 1.45;
}

.word-selection-bar__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}
</style>
