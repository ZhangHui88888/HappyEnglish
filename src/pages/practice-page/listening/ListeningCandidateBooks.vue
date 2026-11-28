<script setup lang="ts">
/**
 * First step of the chapter import: the novels that have chapters with English text.
 * `focusBook` gives the focus back to a novel's button (coming back from its chapters).
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import type { CandidateBook } from 'src/models/practice-listening';
import { PracticeListeningApi } from 'src/services/practice-listening-api';

const emit = defineEmits<{ select: [book: CandidateBook] }>();

const { t } = useI18n();
const { data, loading, error, reload } = useAsyncResource(() =>
  PracticeListeningApi.listCandidateBooks(),
);
const books = computed(() => data.value?.books ?? []);
const list = ref<HTMLElement | null>(null);

function focusBook(bookId: string): void {
  const buttons = list.value?.querySelectorAll<HTMLButtonElement>('[data-book-id]') ?? [];
  const match = Array.from(buttons).find((button) => button.dataset.bookId === bookId);
  (match ?? buttons[0])?.focus();
}

defineExpose({ focusBook });
</script>

<template>
  <PracticeAsyncState
    :loading="loading"
    :error="error"
    :empty="books.length === 0"
    :empty-text="t('practice.listening.chapterDialog.noBooks')"
    @retry="reload"
  >
    <ul ref="list" class="listening-candidates">
      <li v-for="book in books" :key="book.bookId">
        <button
          type="button"
          class="listening-candidate listening-candidate--book"
          :data-book-id="book.bookId"
          @click="emit('select', book)"
        >
          <span class="listening-candidate__text">
            <span class="listening-candidate__title">{{ book.bookTitle }}</span>
            <span class="listening-candidate__meta">
              {{
                t('practice.listening.chapterDialog.chapterCount', {
                  count: book.translatedChapters,
                })
              }}
            </span>
          </span>
          <i class="pi pi-chevron-right" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </PracticeAsyncState>
</template>

<style scoped src="./listening-candidates.css"></style>

<style scoped>
.listening-candidate--book {
  cursor: pointer;
}

.listening-candidate--book:hover {
  border-color: var(--ui-accent);
  background: var(--ui-panel);
}

.listening-candidate--book .pi {
  color: var(--ui-muted);
}
</style>
