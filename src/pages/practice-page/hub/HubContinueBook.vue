<script setup lang="ts">
/** The book of the "continue" card: its name, learned words, the next chapter and the way on. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { WordBookChapter, WordBookDetail } from 'src/models/practice';
import BookProgressBar from '../books/BookProgressBar.vue';
import { unfinishedProgress } from '../books/book-continue';
import { learnedPercent } from '../books/book-library';
import { useBookTexts } from '../books/useBookTexts';

const props = defineProps<{
  book: WordBookDetail;
  /** The chapter to go on with; absent for a book without chapters or with every word mastered. */
  chapter?: WordBookChapter | undefined;
  busy: boolean;
}>();
const emit = defineEmits<{ launch: []; open: [] }>();

const { t } = useI18n();
const { bookTitle, chapterTitle } = usePracticeLabels();
const { progressLines } = useBookTexts();

/** Name of the book and the share of its words that were learned, with the bar's spoken name. */
const heading = computed(() => {
  const { progress, wordCount } = props.book;
  const title = bookTitle(props.book);
  return {
    title,
    percent: learnedPercent(progress.learnedWords, wordCount),
    barLabel: t('practice.hub.continue.progressLabel', { title }),
  };
});
const chapterName = computed(() => (props.chapter ? chapterTitle(props.chapter) : ''));
/** The next chapter; without one the book has no chapters or every word is mastered. */
const nextText = computed(() => {
  if (props.chapter) return t('practice.hub.continue.next', { chapter: chapterName.value });
  const empty = props.book.chapters.length === 0;
  return t(empty ? 'practice.hub.continue.noChapters' : 'practice.hub.continue.allMastered');
});
const unfinishedText = computed(() => {
  const progress = props.chapter ? unfinishedProgress(props.chapter) : undefined;
  return progress ? t('practice.hub.continue.unfinished', progress) : '';
});
/** A book studied before, or a chapter left unfinished, is continued; anything else starts. */
const launchLabel = computed(() => {
  const resumes =
    props.book.lastStudiedAt !== undefined || props.chapter?.unfinishedSessionId !== undefined;
  const key = resumes ? 'practice.hub.continue.resume' : 'practice.hub.continue.start';
  return t(key, { chapter: chapterName.value });
});
</script>

<template>
  <div class="hub-continue">
    <h3 class="hub-continue__title">{{ heading.title }}</h3>
    <BookProgressBar :value="heading.percent" :label="heading.barLabel" />
    <ul class="hub-continue__facts">
      <li v-for="line in progressLines(book)" :key="line">{{ line }}</li>
    </ul>
    <div class="hub-continue__next">
      <p class="hub-continue__chapter">{{ nextText }}</p>
      <p v-if="unfinishedText" class="hub-continue__unfinished">{{ unfinishedText }}</p>
    </div>
    <div class="hub-continue__actions">
      <Button
        v-if="chapter"
        icon="pi pi-play"
        :label="launchLabel"
        :loading="busy"
        @click="emit('launch')"
      />
      <Button
        icon="pi pi-book"
        text
        :label="t('practice.hub.continue.openBook')"
        @click="emit('open')"
      />
    </div>
  </div>
</template>

<style scoped>
.hub-continue {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  min-width: 0;
}

.hub-continue__title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 650;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.hub-continue__facts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.15rem 1rem;
  margin: 0;
  padding: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
  list-style: none;
}

.hub-continue__next {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.6rem;
  margin-top: 0.15rem;
}

.hub-continue__chapter {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 600;
}

.hub-continue__unfinished {
  margin: 0;
  padding: 0.1rem 0.55rem;
  color: rgb(var(--ui-ink));
  font-size: 0.75rem;
  font-weight: 500;
  background: var(--color-warning-opacity-12);
  border: 1px solid var(--color-warning-200);
  border-radius: 999px;
}

.hub-continue__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.25rem;
}
</style>
