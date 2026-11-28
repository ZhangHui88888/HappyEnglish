<script setup lang="ts">
/** A book of "My library": its progress and a button that continues where the learner left off. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { WordBookSummary } from 'src/models/practice';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import BookProgressBar from './BookProgressBar.vue';
import { learnedPercent } from './book-library';
import { useBookTexts } from './useBookTexts';

const props = defineProps<{ book: WordBookSummary; busy: boolean }>();

const emit = defineEmits<{ open: [bookId: number]; continue: [bookId: number] }>();

const { t } = useI18n();
const { bookTitle } = usePracticeLabels();
const { progressLines, studiedLine } = useBookTexts();

const title = computed(() => bookTitle(props.book));
const percent = computed(() =>
  learnedPercent(props.book.progress.learnedWords, props.book.wordCount),
);
/** "Continue" / "Start", named after the book for the list of library cards. */
const action = computed(() => {
  const label = t(
    props.book.lastStudiedAt ? 'practice.common.actions.continue' : 'practice.common.actions.start',
  );
  return { label, name: t('practice.books.namedAction', { action: label, title: title.value }) };
});
</script>

<template>
  <article class="book-library-card">
    <header class="book-library-card__head">
      <button type="button" class="book-library-card__title" @click="emit('open', book.id)">
        {{ title }}
      </button>
      <span v-if="book.kind === 'custom'" class="book-library-card__kind">
        {{ t('practice.books.kinds.custom') }}
      </span>
    </header>
    <BookProgressBar :value="percent" :label="t('practice.books.stats.progressLabel', { title })" />
    <ul class="book-library-card__stats">
      <li v-for="line in progressLines(book)" :key="line">{{ line }}</li>
    </ul>
    <footer class="book-library-card__foot">
      <span class="book-library-card__studied">{{ studiedLine(book) }}</span>
      <Button
        size="small"
        icon="pi pi-play"
        :label="action.label"
        :aria-label="action.name"
        :loading="busy"
        @click="emit('continue', book.id)"
      />
    </footer>
  </article>
</template>

<style scoped>
.book-library-card {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  height: 100%;
  padding: 1rem 1.1rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
  box-shadow: var(--ui-shadow);
}

.book-library-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
}

.book-library-card__title {
  padding: 0;
  border: 0;
  background: none;
  color: rgb(var(--ui-ink));
  font: inherit;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
}

.book-library-card__title:hover {
  color: var(--ui-accent);
}

.book-library-card__kind {
  flex: 0 0 auto;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
  font-size: 0.72rem;
  font-weight: 600;
}

.book-library-card__stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.9rem;
  margin: 0;
  padding: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
  list-style: none;
}

.book-library-card__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-top: auto;
}

.book-library-card__studied {
  color: var(--ui-muted);
  font-size: 0.78rem;
}
</style>
