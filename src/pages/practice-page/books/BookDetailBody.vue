<script setup lang="ts">
/** A loaded word book page: header, start problems, chapter grid, chapter menu and dialogs. */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Menu from 'primevue/menu';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import type {
  WordBookChapter,
  WordBookDetail,
  WordBookSaveResult,
  WordSessionMode,
} from 'src/models/practice';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import BookChapterCard from './BookChapterCard.vue';
import BookDetailHeader from './BookDetailHeader.vue';
import BookLaunchNotice from './BookLaunchNotice.vue';
import ChapterWordsDialog from './ChapterWordsDialog.vue';
import CustomBookDialog from './CustomBookDialog.vue';
import RechapterDialog from './RechapterDialog.vue';
import { continueChapter } from './book-continue';
import { useBookActions } from './useBookActions';
import { useBookLauncher } from './useBookLauncher';
import { useChapterMenu } from './useChapterMenu';

const props = defineProps<{ book: WordBookDetail }>();

const emit = defineEmits<{ changed: [book: WordBookDetail] }>();

const { t } = useI18n();
const { bookTitle, chapterTitle } = usePracticeLabels();
const { pending, failure, launchChapter, continueAt, retryWithMastered, dismiss } =
  useBookLauncher();
const { libraryBusy, toggleLibrary, deleteBook, markChapterKnown } = useBookActions(
  () => props.book,
  (book) => emit('changed', book),
);

const rechaptering = ref(false);
const editing = ref(false);
const wordsVisible = ref(false);
const wordsChapter = ref<WordBookChapter | null>(null);
const chapterMenu = ref<InstanceType<typeof Menu> | null>(null);

function launch(
  chapter: WordBookChapter,
  options: { mode?: WordSessionMode; restart?: boolean } = {},
): void {
  const unfinished = chapter.unfinishedSessionId;
  void launchChapter({
    bookId: props.book.id,
    chapterId: chapter.id,
    ...(unfinished === undefined ? {} : { unfinishedSessionId: unfinished }),
    ...options,
  });
}

const { chapter: menuChapter, items: menuItems } = useChapterMenu({
  bookId: () => props.book.id,
  start: launch,
  markKnown: (chapter) => void markChapterKnown(chapter),
  showWords: (chapter) => {
    wordsChapter.value = chapter;
    wordsVisible.value = true;
  },
});

function openMenu(event: Event, chapter: WordBookChapter): void {
  menuChapter.value = chapter;
  chapterMenu.value?.toggle(event);
}

const target = computed(() => continueChapter(props.book));
const launchLabel = computed(() => {
  const chapter = target.value;
  if (!chapter) return '';
  const resumes =
    props.book.lastStudiedAt !== undefined || chapter.unfinishedSessionId !== undefined;
  const key = resumes ? 'practice.books.launch.continue' : 'practice.books.launch.start';
  return t(key, { chapter: chapterTitle(chapter) });
});
const launchingTarget = computed(
  () => pending.value !== null && pending.value.chapterId === target.value?.id,
);

function launchTarget(): void {
  if (target.value) void continueAt(props.book.id, target.value);
}

const noticeContext = computed(() => {
  const chapter = props.book.chapters.find((entry) => entry.id === failure.value?.chapterId);
  return chapter ? chapterTitle(chapter) : bookTitle(props.book);
});

const onEdited = (result: WordBookSaveResult): void => emit('changed', result.book);
</script>

<template>
  <div class="book-detail">
    <BookDetailHeader
      :book="book"
      :launch-label="launchLabel"
      :launching="launchingTarget"
      :library-busy="libraryBusy"
      @launch="launchTarget"
      @rechapter="rechaptering = true"
      @edit="editing = true"
      @delete="deleteBook"
      @toggle-library="toggleLibrary"
    />
    <BookLaunchNotice
      v-if="failure"
      :error="failure.error"
      :context="noticeContext"
      :busy="pending !== null"
      @retry-mastered="retryWithMastered"
      @dismiss="dismiss"
    />
    <section class="book-detail__chapters">
      <PracticeSectionHeader
        :title="t('practice.books.chapters')"
        :subtitle="t('practice.books.detail.chaptersHint')"
      />
      <p v-if="book.chapters.length === 0" class="book-detail__empty">
        {{ t('practice.books.detail.noChapters') }}
      </p>
      <ul v-else class="book-detail__grid">
        <li v-for="chapter in book.chapters" :key="chapter.id">
          <BookChapterCard
            :chapter="chapter"
            :last-studied="chapter.id === book.lastChapterId"
            :pending="pending?.chapterId === chapter.id"
            @open="launch(chapter)"
            @menu="openMenu($event, chapter)"
          />
        </li>
      </ul>
    </section>
    <Menu ref="chapterMenu" :model="menuItems" popup />
    <RechapterDialog
      v-model:visible="rechaptering"
      :book="book"
      @rechaptered="emit('changed', $event)"
    />
    <CustomBookDialog
      v-if="book.kind === 'custom'"
      v-model:visible="editing"
      :book-id="book.id"
      @saved="onEdited"
    />
    <ChapterWordsDialog v-model:visible="wordsVisible" :book-id="book.id" :chapter="wordsChapter" />
  </div>
</template>

<style scoped>
.book-detail {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  min-width: 0;
}

.book-detail__chapters {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.book-detail__empty {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.88rem;
}

.book-detail__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
  gap: 0.65rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
