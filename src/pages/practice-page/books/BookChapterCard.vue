<script setup lang="ts">
/**
 * One chapter of a word book. The whole card opens the chapter (its unfinished session, or a new
 * one); the corner button opens the chapter's menu.
 */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { WordBookChapter } from 'src/models/practice';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import BookProgressBar from './BookProgressBar.vue';
import { unfinishedProgress } from './book-continue';
import { learnedPercent } from './book-library';
import { useBookTexts } from './useBookTexts';

const props = defineProps<{
  chapter: WordBookChapter;
  /** The chapter of the book's newest session. */
  lastStudied: boolean;
  /** A session of this chapter is being started. */
  pending: boolean;
}>();

const emit = defineEmits<{ open: []; menu: [event: Event] }>();

const { t } = useI18n();
const { chapterTitle } = usePracticeLabels();
const { percentText } = useBookTexts();
const infoId = useId();

const title = computed(() => chapterTitle(props.chapter));
const percent = computed(() => learnedPercent(props.chapter.learnedWords, props.chapter.wordCount));
/** ✓ with the last accuracy, or "done" for a completed session without answered words. */
const done = computed(() => {
  const value = props.chapter.lastAccuracy;
  if (value !== undefined) {
    const shown = percentText(value);
    return { shown, spoken: t('practice.books.chapter.lastAccuracy', { value: shown }) };
  }
  if (!props.chapter.completed) return undefined;
  const label = t('practice.books.chapter.completed');
  return { shown: label, spoken: label };
});
const unfinished = computed(() => {
  const progress = unfinishedProgress(props.chapter);
  return progress ? t('practice.books.chapter.unfinished', progress) : '';
});
const hasBadges = computed(() => !!done.value || unfinished.value !== '' || props.lastStudied);
const stateClass = computed(() => ({
  'chapter-card--unfinished': unfinished.value !== '',
  'chapter-card--last': props.lastStudied,
}));
</script>

<template>
  <article class="chapter-card" :class="stateClass">
    <div class="chapter-card__head">
      <button
        type="button"
        class="chapter-card__open"
        :disabled="pending"
        :aria-busy="pending"
        :aria-describedby="infoId"
        @click="emit('open')"
      >
        {{ title }}
      </button>
      <i v-if="pending" class="pi pi-spin pi-spinner chapter-card__spinner" aria-hidden="true" />
      <Button
        class="chapter-card__menu"
        text
        rounded
        size="small"
        icon="pi pi-ellipsis-v"
        aria-haspopup="menu"
        :aria-label="t('practice.books.chapter.menu', { chapter: title })"
        @click="emit('menu', $event)"
      />
    </div>
    <div :id="infoId" class="chapter-card__info">
      <p class="chapter-card__line">
        {{ t('practice.common.units.words', { count: chapter.wordCount }) }}
      </p>
      <p class="chapter-card__line">
        {{
          t('practice.books.chapter.progress', {
            learned: chapter.learnedWords,
            mastered: chapter.masteredWords,
          })
        }}
      </p>
      <p v-if="hasBadges" class="chapter-card__badges">
        <span v-if="done" class="chapter-card__badge chapter-card__badge--accuracy">
          <i class="pi pi-check" aria-hidden="true" />
          <span class="chapter-card__sr">{{ done.spoken }}</span>
          <span aria-hidden="true">{{ done.shown }}</span>
        </span>
        <span v-if="unfinished" class="chapter-card__badge chapter-card__badge--unfinished">
          {{ unfinished }}
        </span>
        <span v-if="lastStudied" class="chapter-card__badge chapter-card__badge--last">
          {{ t('practice.books.chapter.lastStudied') }}
        </span>
      </p>
    </div>
    <BookProgressBar
      thin
      :value="percent"
      :label="t('practice.books.chapter.progressLabel', { chapter: title })"
    />
  </article>
</template>

<style scoped>
.chapter-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  height: 100%;
  padding: 0.65rem 0.55rem 0.75rem 0.85rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
  transition: border-color 0.15s ease;
}

.chapter-card:hover {
  border-color: var(--ui-accent);
}

.chapter-card--unfinished {
  border-color: var(--color-warning-200);
}

.chapter-card--last {
  box-shadow: inset 3px 0 0 var(--ui-accent);
}

.chapter-card__head {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 2rem;
}

.chapter-card__open {
  flex: 1 1 auto;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.35;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

/* The chapter button covers the whole card; only the menu button sits above it. */
.chapter-card__open::after {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  content: '';
}

.chapter-card .chapter-card__open:focus-visible {
  outline: none;
}

.chapter-card .chapter-card__open:focus-visible::after {
  outline: 2px solid var(--ui-accent);
  outline-offset: 2px;
}

.chapter-card__open:disabled {
  cursor: progress;
}

.chapter-card__spinner {
  color: var(--ui-accent);
  font-size: 0.85rem;
}

.chapter-card__menu {
  position: relative;
  z-index: 1;
  flex: 0 0 auto;
}

.chapter-card__info {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.chapter-card__line {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.78rem;
  line-height: 1.4;
}

.chapter-card__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin: 0.25rem 0 0;
}

.chapter-card__badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.5;
}

.chapter-card__badge--accuracy {
  background: var(--color-success-opacity-12);
  color: var(--color-success);
}

.chapter-card__badge--unfinished {
  background: var(--color-warning-opacity-12);
  color: var(--color-warning-200);
}

.chapter-card__badge--last {
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
}

.chapter-card__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .chapter-card {
    transition: none;
  }
}
</style>
