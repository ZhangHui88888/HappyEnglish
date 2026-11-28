<script setup lang="ts">
/**
 * "From a novel chapter": pick a novel, then one of its chapters with English text. The novel
 * list stays mounted while a novel's chapters show, so going back keeps it (no reload) and gives
 * the focus back to that novel.
 */
import { nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import type { CandidateBook, ChapterCandidate } from 'src/models/practice-listening';
import ListeningCandidateBooks from './ListeningCandidateBooks.vue';
import ListeningCandidateChapters from './ListeningCandidateChapters.vue';

defineProps<{ visible: boolean }>();

const emit = defineEmits<{
  'update:visible': [value: boolean];
  import: [chapter: ChapterCandidate];
}>();

/** What the novel list exposes (its `.vue` type is not visible to every type-aware tool). */
interface BookListExposed {
  focusBook: (bookId: string) => void;
}

const { t } = useI18n();
/** Kept while the dialog is closed, so reopening it shows the same novel again. */
const book = ref<CandidateBook>();
const bookList = ref<BookListExposed | null>(null);

function backToBooks(): void {
  const left = book.value?.bookId;
  book.value = undefined;
  if (left !== undefined) void nextTick(() => bookList.value?.focusBook(left));
}
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    :header="t('practice.listening.chapterDialog.title')"
    desktop-width="38rem"
    @update:visible="emit('update:visible', $event)"
  >
    <div class="listening-chapter-dialog">
      <p class="listening-chapter-dialog__hint">
        {{ t('practice.listening.chapterDialog.hint') }}
      </p>
      <ListeningCandidateChapters
        v-if="book"
        :key="book.bookId"
        :book="book"
        @back="backToBooks"
        @import="emit('import', $event)"
      />
      <div v-show="!book">
        <ListeningCandidateBooks ref="bookList" @select="book = $event" />
      </div>
    </div>
  </AdaptiveDialog>
</template>

<style scoped>
.listening-chapter-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.listening-chapter-dialog__hint {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.5;
}
</style>
