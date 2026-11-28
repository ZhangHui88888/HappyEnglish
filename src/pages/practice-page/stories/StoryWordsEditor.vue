<script setup lang="ts">
/** The words of the next story: chips, a field to type more, and pickers for learner lists. */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { StoryWriterRun } from './story-writer-run';
import { splitWordInput, type StoryWordSource } from './story-words';
import StoryWordPickerDialog from './StoryWordPickerDialog.vue';

const props = defineProps<{ run: StoryWriterRun; disabled: boolean }>();

const { t } = useI18n();
const limits = PRACTICE_LIMITS.storyPromptWords;
const draft = ref('');
const pickerVisible = ref(false);
const pickerSource = ref<StoryWordSource>('errors');

const words = computed(() => props.run.words.value);
const needsMore = computed(() => words.value.length < limits.min);
const countText = computed(() => {
  const count = t('practice.stories.writer.count', { count: words.value.length, max: limits.max });
  return needsMore.value
    ? `${count} · ${t('practice.stories.writer.needMore', { min: limits.min })}`
    : count;
});
const noticeText = computed(() => {
  const notice = props.run.wordsNotice.value;
  const parts = [
    notice?.rejected.length
      ? t('practice.stories.writer.rejected', { words: notice.rejected.join(', ') })
      : '',
    notice?.overflow
      ? t('practice.stories.writer.overflow', { max: limits.max, count: notice.overflow })
      : '',
  ];
  return parts.filter((part) => part !== '').join(' ');
});

const add = (): void => {
  const pieces = splitWordInput(draft.value);
  if (pieces.length === 0) return;
  props.run.addWords(pieces);
  draft.value = '';
};

const onEnter = (event: KeyboardEvent): void => {
  // Enter also confirms an IME composition; only a plain Enter adds the words.
  if (event.isComposing) return;
  event.preventDefault();
  add();
};

const openPicker = (source: StoryWordSource): void => {
  pickerSource.value = source;
  pickerVisible.value = true;
};
</script>

<template>
  <div class="story-words">
    <ul v-if="words.length > 0" class="story-words__chips" :aria-label="countText">
      <li v-for="word in words" :key="word" class="story-words__chip">
        <span lang="en">{{ word }}</span>
        <button
          type="button"
          class="story-words__remove"
          :aria-label="t('practice.stories.writer.removeWord', { word })"
          :disabled="disabled"
          @click="run.removeWord(word)"
        >
          <i class="pi pi-times" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <div class="story-words__entry">
      <InputText
        v-model="draft"
        class="story-words__input"
        lang="en"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        :placeholder="t('practice.stories.writer.inputPlaceholder')"
        :aria-label="t('practice.stories.writer.inputLabel')"
        :disabled="disabled"
        @keydown.enter="onEnter"
      />
      <Button
        icon="pi pi-plus"
        :label="t('practice.common.actions.add')"
        :disabled="disabled || draft.trim() === ''"
        @click="add"
      />
    </div>
    <div class="story-words__sources">
      <Button
        text
        size="small"
        icon="pi pi-history"
        :label="t('practice.stories.writer.fromMistakes')"
        :disabled="disabled"
        @click="openPicker('errors')"
      />
      <Button
        text
        size="small"
        icon="pi pi-star"
        :label="t('practice.stories.writer.fromFavorites')"
        :disabled="disabled"
        @click="openPicker('favorites')"
      />
      <Button
        v-if="words.length > 0"
        text
        size="small"
        severity="secondary"
        icon="pi pi-trash"
        :label="t('practice.stories.writer.clear')"
        :disabled="disabled"
        @click="run.clearWords()"
      />
    </div>
    <p class="story-words__count" :class="{ 'story-words__count--short': needsMore }">
      {{ countText }}
    </p>
    <p v-if="noticeText" class="story-words__notice" role="status">{{ noticeText }}</p>
    <StoryWordPickerDialog
      v-model:visible="pickerVisible"
      :source="pickerSource"
      :taken="words"
      @pick="run.addWords"
    />
  </div>
</template>

<style scoped>
.story-words {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.story-words__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.story-words__chip {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  max-width: 100%;
  padding: 0.2rem 0.25rem 0.2rem 0.65rem;
  overflow-wrap: anywhere;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
  font-size: 0.875rem;
}

.story-words__remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ui-muted);
  font-size: 0.7rem;
  cursor: pointer;
}

.story-words__remove:hover:not(:disabled) {
  background: var(--white-opacity-10);
  color: rgb(var(--ui-ink));
}

.story-words__remove:disabled {
  cursor: default;
  opacity: 0.5;
}

.story-words__entry {
  display: flex;
  gap: 0.5rem;
}

.story-words__input {
  flex: 1 1 auto;
  min-width: 0;
}

.story-words__sources {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.5rem;
}

.story-words__count {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.story-words__count--short {
  color: var(--color-warning-200);
}

.story-words__notice {
  margin: 0;
  padding: 0.5rem 0.7rem;
  border-radius: 0.5rem;
  background: var(--color-warning-opacity-12);
  color: rgb(var(--ui-ink));
  font-size: 0.82rem;
  line-height: 1.5;
}
</style>
