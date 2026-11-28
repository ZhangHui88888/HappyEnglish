<script setup lang="ts">
/** A built-in word book of "All word books" with its size and the add-to-library switch. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { WordBookSummary } from 'src/models/practice';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { useBookTexts } from './useBookTexts';

const props = defineProps<{ book: WordBookSummary; busy: boolean }>();

const emit = defineEmits<{ open: [bookId: number]; toggle: [book: WordBookSummary] }>();

const { t } = useI18n();
const { bookTitle } = usePracticeLabels();
const { sizeLines, libraryAction } = useBookTexts();

const SEPARATOR = ' · ';

const title = computed(() => bookTitle(props.book));
const meta = computed(() => sizeLines(props.book).join(SEPARATOR));
/**
 * The visible text says what the switch is now ("Add to my library" / "In my library"), so it is
 * no `aria-pressed` toggle; its name adds the book, as eight of them share one list.
 */
const toggleButton = computed(() => {
  const action = libraryAction(props.book.inLibrary);
  return {
    ...action,
    name: t('practice.books.namedAction', { action: action.label, title: title.value }),
  };
});
</script>

<template>
  <article class="book-catalog-item" :class="{ 'book-catalog-item--added': book.inLibrary }">
    <div class="book-catalog-item__copy">
      <button type="button" class="book-catalog-item__title" @click="emit('open', book.id)">
        {{ title }}
      </button>
      <p class="book-catalog-item__meta">{{ meta }}</p>
    </div>
    <Button
      size="small"
      :outlined="!book.inLibrary"
      :text="book.inLibrary"
      :icon="toggleButton.icon"
      :label="toggleButton.label"
      :aria-label="toggleButton.name"
      :loading="busy"
      @click="emit('toggle', book)"
    />
  </article>
</template>

<style scoped>
.book-catalog-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.75rem 0.9rem;
  border-bottom: 1px solid var(--ui-border);
}

.book-catalog-item--added .book-catalog-item__title {
  color: var(--ui-accent);
}

.book-catalog-item__copy {
  display: flex;
  flex: 1 1 14rem;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.book-catalog-item__title {
  align-self: flex-start;
  padding: 0;
  border: 0;
  background: none;
  color: rgb(var(--ui-ink));
  font: inherit;
  font-size: 0.95rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.book-catalog-item__title:hover {
  text-decoration: underline;
}

.book-catalog-item__meta {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
  line-height: 1.5;
}
</style>
