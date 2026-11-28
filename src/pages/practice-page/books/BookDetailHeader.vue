<script setup lang="ts">
/** Head of a word book page: name, facts, progress and the book's actions. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { WordBookDetail } from 'src/models/practice';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import BookProgressBar from './BookProgressBar.vue';
import { learnedPercent } from './book-library';
import { useBookTexts } from './useBookTexts';

const props = defineProps<{
  book: WordBookDetail;
  /** "Start Chapter 1" / "Continue Chapter 6"; empty when the book has no chapter. */
  launchLabel: string;
  launching: boolean;
  libraryBusy: boolean;
}>();

const emit = defineEmits<{
  launch: [];
  rechapter: [];
  edit: [];
  delete: [];
  toggleLibrary: [];
}>();

const { t } = useI18n();
const { bookTitle } = usePracticeLabels();
const { sizeLines, progressLines, studiedLine, libraryAction } = useBookTexts();

const title = computed(() => bookTitle(props.book));
const custom = computed(() => props.book.kind === 'custom');
const percent = computed(() =>
  learnedPercent(props.book.progress.learnedWords, props.book.wordCount),
);
const facts = computed(() => sizeLines(props.book, true));
const libraryButton = computed(() => libraryAction(props.book.inLibrary));
</script>

<template>
  <header class="book-detail-header">
    <div class="book-detail-header__intro">
      <span class="book-detail-header__kind">{{ t(`practice.books.kinds.${book.kind}`) }}</span>
      <h2 class="book-detail-header__title">{{ title }}</h2>
      <p v-if="book.description" class="book-detail-header__description">
        {{ book.description }}
      </p>
      <ul class="book-detail-header__facts">
        <li v-for="fact in facts" :key="fact">{{ fact }}</li>
      </ul>
    </div>
    <div class="book-detail-header__progress">
      <BookProgressBar
        :value="percent"
        :label="t('practice.books.stats.progressLabel', { title })"
      />
      <ul class="book-detail-header__stats">
        <li v-for="line in progressLines(book)" :key="line">{{ line }}</li>
        <li>{{ studiedLine(book) }}</li>
      </ul>
    </div>
    <div class="book-detail-header__actions">
      <Button
        v-if="launchLabel"
        icon="pi pi-play"
        :label="launchLabel"
        :loading="launching"
        @click="emit('launch')"
      />
      <Button
        outlined
        icon="pi pi-sliders-h"
        :label="t('practice.books.detail.rechapter')"
        @click="emit('rechapter')"
      />
      <template v-if="custom">
        <Button
          text
          icon="pi pi-pencil"
          :label="t('practice.common.actions.edit')"
          @click="emit('edit')"
        />
        <Button
          text
          severity="danger"
          icon="pi pi-trash"
          :label="t('practice.common.actions.delete')"
          @click="emit('delete')"
        />
      </template>
      <Button
        v-else
        text
        :icon="libraryButton.icon"
        :label="libraryButton.label"
        :loading="libraryBusy"
        @click="emit('toggleLibrary')"
      />
    </div>
  </header>
</template>

<style scoped>
.book-detail-header {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem 1.35rem;
  border: 1px solid var(--ui-border);
  border-radius: 16px;
  background: var(--ui-panel);
  color: rgb(var(--ui-ink));
}

.book-detail-header__intro {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.35rem;
}

.book-detail-header__kind {
  color: var(--ui-accent);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.book-detail-header__title {
  margin: 0;
  font-size: 1.3rem;
  font-weight: 650;
  line-height: 1.3;
}

.book-detail-header__description {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.88rem;
  line-height: 1.55;
  white-space: pre-line;
}

.book-detail-header__facts,
.book-detail-header__stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  margin: 0;
  padding: 0;
  color: var(--ui-muted);
  font-size: 0.82rem;
  list-style: none;
}

.book-detail-header__progress {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-width: 36rem;
}

.book-detail-header__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
</style>
