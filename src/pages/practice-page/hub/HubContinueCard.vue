<script setup lang="ts">
/**
 * "Continue learning": the word book studied last (or the first one of the library) with the
 * chapter to go on with — its unfinished session is reopened, otherwise a new chapter session
 * starts (the rule of the word books view, `continueChapter`). An empty library asks the
 * learner to choose a book; a refused start is explained inline.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { WordBookDetail } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import BookLaunchNotice from '../books/BookLaunchNotice.vue';
import { continueChapter } from '../books/book-continue';
import { useBookLauncher } from '../books/useBookLauncher';
import HubCard from './HubCard.vue';
import HubContinueBook from './HubContinueBook.vue';
import HubEmptyAction from './HubEmptyAction.vue';
import { pickContinueBook } from './hub-continue';

/** The book to continue, with its chapters; `null` when there is nothing to continue. */
async function loadContinueBook(): Promise<WordBookDetail | null> {
  const { books } = await PracticeApi.listBooks();
  const book = pickContinueBook(books);
  if (!book) return null;
  const detail = await PracticeApi.getBook(book.id);
  return detail.book;
}

const { t } = useI18n();
const { bookTitle, chapterTitle } = usePracticeLabels();
const navigation = usePracticeNavigation();
const { pending, failure, continueAt, retryWithMastered, dismiss } = useBookLauncher();
const { data, loading, error, reload } = useAsyncResource(loadContinueBook);

const chapter = computed(() => (data.value ? continueChapter(data.value) : undefined));
/** What the notice names when a start is refused: the chapter, else the book. */
const failedName = computed(() => {
  if (chapter.value) return chapterTitle(chapter.value);
  return data.value ? bookTitle(data.value) : '';
});

function launch(book: WordBookDetail): void {
  if (chapter.value) void continueAt(book.id, chapter.value);
}
</script>

<template>
  <HubCard :title="t('practice.hub.continue.title')" icon="pi pi-play-circle">
    <PracticeAsyncState :loading="loading" :error="error" @retry="reload">
      <template v-if="data">
        <HubContinueBook
          :book="data"
          :chapter="chapter"
          :busy="pending !== null"
          @launch="launch(data)"
          @open="navigation.openBook(data.id)"
        />
        <BookLaunchNotice
          v-if="failure"
          :error="failure.error"
          :context="failedName"
          :busy="pending !== null"
          @retry-mastered="retryWithMastered"
          @dismiss="dismiss"
        />
      </template>
      <HubEmptyAction
        v-else
        icon="pi pi-book"
        :text="t('practice.hub.continue.empty')"
        :action-label="t('practice.hub.continue.choose')"
        @action="navigation.openView('books')"
      />
    </PracticeAsyncState>
  </HubCard>
</template>
