<script setup lang="ts">
/**
 * Picks a word book (library books first) and one or several of its chapters. Used by the
 * study plan, typing and mistake-book filters: `v-model:book-id`, `v-model:chapters`, `multiple`.
 */
import { computed, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Select from 'primevue/select';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { WordBookChapter, WordBookSummary, WordChapterRef } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { isInLibrary } from 'src/pages/practice-page/books/book-library';

const props = withDefaults(
  defineProps<{
    bookId?: number | undefined;
    chapters?: WordChapterRef[] | undefined;
    /**
     * Several chapters may be chosen; otherwise picking one replaces the previous choice and
     * picking the chosen one again clears it.
     */
    multiple?: boolean | undefined;
  }>(),
  { bookId: undefined, chapters: () => [], multiple: false },
);

const emit = defineEmits<{
  'update:bookId': [bookId: number | undefined];
  'update:chapters': [chapters: WordChapterRef[]];
}>();

const { t } = useI18n();
const { bookTitle, chapterTitle } = usePracticeLabels();
const selectId = useId();

const books = useAsyncResource(() => PracticeApi.listBooks());
const detail = useAsyncResource(
  async () => {
    const bookId = props.bookId;
    return bookId === undefined ? undefined : (await PracticeApi.getBook(bookId)).book;
  },
  { immediate: false },
);
const booksLoading = books.loading;
const booksError = books.error;
const chaptersLoading = detail.loading;
const chaptersError = detail.error;

/** Without a book no chapter can stay selected. */
watch(
  () => props.bookId,
  (bookId) => {
    if (bookId !== undefined) void detail.reload();
    else if (props.chapters.length > 0) emit('update:chapters', []);
  },
  { immediate: true },
);

/**
 * A parent that switches the book itself may still hold chapters of the previous book: once the
 * new book is loaded, chapters it does not contain are dropped. Chapters a parent sets together
 * with their book (an edited plan task) belong to it and stay.
 */
watch(
  () => detail.data.value,
  (book) => {
    if (!book || book.id !== props.bookId) return;
    const ids = new Set(book.chapters.map((chapter) => chapter.id));
    const kept = props.chapters.filter((chapter) => ids.has(chapter.id));
    if (kept.length < props.chapters.length) emit('update:chapters', kept);
  },
);

const toOption = (book: WordBookSummary) => ({ value: book.id, label: bookTitle(book) });

const bookGroups = computed(() => {
  const all = books.data.value?.books ?? [];
  return [
    { label: t('practice.books.library.title'), items: all.filter(isInLibrary).map(toOption) },
    {
      label: t('practice.books.picker.otherBooks'),
      items: all.filter((book) => !isInLibrary(book)).map(toOption),
    },
  ].filter((group) => group.items.length > 0);
});

const bookChapters = computed<WordBookChapter[]>(() =>
  detail.data.value?.id === props.bookId ? (detail.data.value?.chapters ?? []) : [],
);
const selectedIds = computed(() => new Set(props.chapters.map((chapter) => chapter.id)));

const toRef = ({ id, position, title }: WordBookChapter): WordChapterRef => ({
  id,
  position,
  ...(title === undefined ? {} : { title }),
});

/** Another book, or none (the clear button): the chapters of the previous book are deselected. */
function chooseBook(bookId: number | null): void {
  const next = bookId ?? undefined;
  if (next === props.bookId) return;
  emit('update:bookId', next);
  emit('update:chapters', []);
}

/** Single mode: picking a chapter replaces the choice, picking the chosen one clears it. */
function toggleChapter(chapter: WordBookChapter): void {
  if (!props.multiple) {
    emit('update:chapters', selectedIds.value.has(chapter.id) ? [] : [toRef(chapter)]);
    return;
  }
  const next = selectedIds.value.has(chapter.id)
    ? bookChapters.value.filter(
        (entry) => entry.id !== chapter.id && selectedIds.value.has(entry.id),
      )
    : bookChapters.value.filter(
        (entry) => entry.id === chapter.id || selectedIds.value.has(entry.id),
      );
  emit('update:chapters', next.map(toRef));
}

const selectAll = (): void => emit('update:chapters', bookChapters.value.map(toRef));
const clearAll = (): void => emit('update:chapters', []);
</script>

<template>
  <div class="chapter-picker">
    <PracticeAsyncState
      :loading="booksLoading"
      :error="booksError"
      :empty="bookGroups.length === 0"
      :empty-text="t('practice.books.picker.noBooks')"
      @retry="books.reload"
    >
      <div class="chapter-picker__field">
        <label :id="`${selectId}-label`" class="chapter-picker__label" :for="selectId">
          {{ t('practice.common.labels.book') }}
        </label>
        <Select
          :label-id="selectId"
          :aria-labelledby="`${selectId}-label`"
          :model-value="bookId ?? null"
          :options="bookGroups"
          option-label="label"
          option-value="value"
          option-group-label="label"
          option-group-children="items"
          :placeholder="t('practice.books.picker.chooseBook')"
          show-clear
          class="chapter-picker__select"
          @update:model-value="chooseBook"
        />
      </div>
      <p v-if="bookId === undefined" class="chapter-picker__hint">
        {{ t('practice.books.picker.chooseBookFirst') }}
      </p>
      <PracticeAsyncState
        v-else
        :loading="chaptersLoading"
        :error="chaptersError"
        @retry="detail.reload"
      >
        <div class="chapter-picker__bar">
          <span class="chapter-picker__label">{{ t('practice.books.chapters') }}</span>
          <template v-if="multiple">
            <span class="chapter-picker__count">
              {{ t('practice.books.picker.selected', { count: chapters.length }) }}
            </span>
            <Button
              text
              size="small"
              :label="t('practice.books.picker.selectAll')"
              @click="selectAll"
            />
            <Button text size="small" :label="t('practice.books.picker.clear')" @click="clearAll" />
          </template>
        </div>
        <div
          class="chapter-picker__chapters"
          role="group"
          :aria-label="t('practice.books.chapters')"
        >
          <button
            v-for="chapter in bookChapters"
            :key="chapter.id"
            type="button"
            class="chapter-picker__chapter"
            :aria-pressed="selectedIds.has(chapter.id)"
            @click="toggleChapter(chapter)"
          >
            {{ chapterTitle(chapter) }}
          </button>
        </div>
      </PracticeAsyncState>
    </PracticeAsyncState>
  </div>
</template>

<style scoped>
.chapter-picker {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  color: rgb(var(--ui-ink));
}

.chapter-picker__field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.chapter-picker__label {
  font-size: 0.85rem;
  font-weight: 600;
}

.chapter-picker__select {
  width: 100%;
  max-width: 24rem;
}

.chapter-picker__hint {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.82rem;
}

.chapter-picker__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
  margin-bottom: 0.4rem;
}

.chapter-picker__count {
  margin-right: auto;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.chapter-picker__chapters {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
  gap: 0.35rem;
  max-height: 16rem;
  padding: 0.1rem;
  overflow-y: auto;
}

.chapter-picker__chapter {
  padding: 0.35rem 0.5rem;
  border: 1px solid var(--ui-border);
  border-radius: 8px;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
  font: inherit;
  font-size: 0.82rem;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.chapter-picker__chapter:hover {
  border-color: var(--ui-accent);
}

.chapter-picker__chapter[aria-pressed='true'] {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
  font-weight: 600;
}

.chapter-picker__chapter:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: 2px;
}
</style>
