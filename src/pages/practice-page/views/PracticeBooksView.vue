<script setup lang="ts">
/**
 * Word books (`/practice/books`): "My library" with progress and continue, "All word books" with
 * the built-in books, the dictionary hint when there are none, and the custom book editor.
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { WordBookSummary } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import BookCatalogItem from '../books/BookCatalogItem.vue';
import BookLaunchNotice from '../books/BookLaunchNotice.vue';
import BookLibraryCard from '../books/BookLibraryCard.vue';
import BooksDictionaryNotice from '../books/BooksDictionaryNotice.vue';
import CustomBookDialog from '../books/CustomBookDialog.vue';
import { splitShelves } from '../books/book-library';
import { useBookLauncher } from '../books/useBookLauncher';
import { useLibraryToggle } from '../books/useLibraryToggle';

const { t } = useI18n();
const { bookTitle } = usePracticeLabels();
const navigation = usePracticeNavigation();
const { data, loading, error, reload } = useAsyncResource(() => PracticeApi.listBooks());
const { pending, failure, continueBook, retryWithMastered, dismiss } = useBookLauncher();
const { busyIds, toggle } = useLibraryToggle();
const creating = ref(false);

const books = computed(() => data.value?.books ?? []);
const shelves = computed(() => splitShelves(books.value));
const hasBuiltins = computed(() => shelves.value.catalog.length > 0);
/** Without built-in books the dictionary notice already says what to do. */
const showEmptyLibrary = computed(() => shelves.value.library.length === 0 && hasBuiltins.value);

const failedBook = computed(() => {
  const bookId = failure.value?.bookId;
  return books.value.find((book) => book.id === bookId);
});

async function toggleLibrary(book: WordBookSummary): Promise<void> {
  const updated = await toggle(book);
  if (!updated || !data.value) return;
  data.value = {
    books: data.value.books.map((entry) => (entry.id === updated.id ? updated : entry)),
  };
}
</script>

<template>
  <div class="practice-books">
    <PracticeAsyncState :loading="loading" :error="error" @retry="reload">
      <BooksDictionaryNotice v-if="!hasBuiltins" @create="creating = true" />
      <section class="practice-books__section">
        <PracticeSectionHeader
          :title="t('practice.books.library.title')"
          :subtitle="t('practice.books.library.subtitle')"
        >
          <template #actions>
            <Button
              size="small"
              icon="pi pi-plus"
              :label="t('practice.books.editor.open')"
              @click="creating = true"
            />
          </template>
        </PracticeSectionHeader>
        <BookLaunchNotice
          v-if="failure && failedBook"
          :error="failure.error"
          :context="bookTitle(failedBook)"
          :busy="pending !== null"
          @retry-mastered="retryWithMastered"
          @dismiss="dismiss"
        />
        <p v-if="showEmptyLibrary" class="practice-books__empty">
          {{ t('practice.books.library.empty') }}
        </p>
        <ul v-if="shelves.library.length > 0" class="practice-books__library">
          <li v-for="book in shelves.library" :key="book.id">
            <BookLibraryCard
              :book="book"
              :busy="pending?.bookId === book.id"
              @open="navigation.openBook"
              @continue="continueBook"
            />
          </li>
        </ul>
      </section>
      <section v-if="hasBuiltins" class="practice-books__section">
        <PracticeSectionHeader
          :title="t('practice.books.catalog.title')"
          :subtitle="t('practice.books.catalog.subtitle')"
        />
        <ul class="practice-books__catalog">
          <li v-for="book in shelves.catalog" :key="book.id">
            <BookCatalogItem
              :book="book"
              :busy="busyIds.has(book.id)"
              @open="navigation.openBook"
              @toggle="toggleLibrary"
            />
          </li>
        </ul>
      </section>
    </PracticeAsyncState>
    <CustomBookDialog v-model:visible="creating" @saved="reload" @open="navigation.openBook" />
  </div>
</template>

<style scoped>
.practice-books {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  min-width: 0;
}

.practice-books__section {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  min-width: 0;
}

.practice-books__empty {
  margin: 0;
  padding: 1.25rem;
  border: 1px dashed var(--ui-border);
  border-radius: 14px;
  color: var(--ui-muted);
  font-size: 0.88rem;
  line-height: 1.5;
  text-align: center;
}

.practice-books__library {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
  gap: 0.85rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.practice-books__catalog {
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
  list-style: none;
}

.practice-books__catalog > li:last-child :deep(.book-catalog-item) {
  border-bottom: 0;
}
</style>
