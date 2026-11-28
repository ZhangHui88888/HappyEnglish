<script setup lang="ts">
/** A word book (`/practice/books/:bookId`): loads the book and hands it to the page body. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { injectPracticePage } from 'src/composables/practice-page/usePracticePage';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { WordBookDetail } from 'src/models/practice';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import BookDetailBody from '../books/BookDetailBody.vue';

const { t } = useI18n();
const page = injectPracticePage();
const navigation = usePracticeNavigation();

const { data, loading, error, reload } = useAsyncResource(() => {
  const bookId = page.bookId.value;
  return bookId === undefined
    ? Promise.reject(new ApiError('', 404, 'book_not_found'))
    : PracticeApi.getBook(bookId);
});

const book = computed(() => data.value?.book);

function replaceBook(next: WordBookDetail): void {
  data.value = { book: next };
}
</script>

<template>
  <div class="practice-book-detail">
    <Button
      class="practice-book-detail__back"
      text
      size="small"
      icon="pi pi-arrow-left"
      :label="t('practice.books.detail.back')"
      @click="navigation.openView('books')"
    />
    <PracticeAsyncState :loading="loading" :error="error" :empty="!book" @retry="reload">
      <BookDetailBody v-if="book" :book="book" @changed="replaceBook" />
    </PracticeAsyncState>
  </div>
</template>

<style scoped>
.practice-book-detail {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.75rem;
  min-width: 0;
}

.practice-book-detail__back {
  align-self: flex-start;
}
</style>
