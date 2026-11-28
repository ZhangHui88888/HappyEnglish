<script setup lang="ts">
/**
 * Second step of the chapter import: the chapters of one novel that have English text. The
 * novel's title takes the focus when the list opens (the book button that had it is gone).
 */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import type { CandidateBook, ChapterCandidate } from 'src/models/practice-listening';
import { PracticeListeningApi } from 'src/services/practice-listening-api';

const props = defineProps<{ book: CandidateBook }>();

const emit = defineEmits<{ back: []; import: [chapter: ChapterCandidate] }>();

const { t } = useI18n();
const { data, loading, error, reload } = useAsyncResource(() =>
  PracticeListeningApi.listChapterCandidates(props.book.bookId),
);

const heading = ref<HTMLElement | null>(null);

interface ChapterRow {
  chapter: ChapterCandidate;
  imported: boolean;
  actionLabel: string;
  /** The action with the chapter's title, for screen readers (every row has the same button). */
  actionName: string;
  /** Importing an imported chapter again is the secondary action of its row. */
  actionSeverity: 'secondary' | undefined;
}

const rows = computed<ChapterRow[]>(() =>
  (data.value?.chapters ?? []).map((chapter) => {
    const imported = chapter.materialId !== undefined;
    const title = chapter.chapterTitle;
    return imported
      ? {
          chapter,
          imported,
          actionLabel: t('practice.listening.chapterDialog.importAgain'),
          actionName: t('practice.listening.chapterDialog.importAgainLabel', { title }),
          actionSeverity: 'secondary',
        }
      : {
          chapter,
          imported,
          actionLabel: t('practice.listening.chapterDialog.import'),
          actionName: t('practice.listening.chapterDialog.importLabel', { title }),
          actionSeverity: undefined,
        };
  }),
);

onMounted(() => heading.value?.focus());
</script>

<template>
  <div class="listening-chapters">
    <div class="listening-chapters__header">
      <Button
        size="small"
        text
        icon="pi pi-arrow-left"
        :label="t('practice.listening.chapterDialog.allBooks')"
        @click="emit('back')"
      />
      <h3 ref="heading" class="listening-chapters__book" tabindex="-1">{{ book.bookTitle }}</h3>
    </div>
    <PracticeAsyncState
      :loading="loading"
      :error="error"
      :empty="rows.length === 0"
      :empty-text="t('practice.listening.chapterDialog.noChapters')"
      @retry="reload"
    >
      <ul class="listening-candidates">
        <li v-for="row in rows" :key="row.chapter.chapterId" class="listening-candidate">
          <span class="listening-candidate__text">
            <span class="listening-candidate__title">{{ row.chapter.chapterTitle }}</span>
            <span class="listening-candidate__meta">
              {{
                t('practice.listening.chapterDialog.paragraphCount', {
                  count: row.chapter.translatedParagraphs,
                })
              }}
              <span v-if="row.imported" class="listening-chapters__imported">
                <i class="pi pi-check" aria-hidden="true" />
                {{ t('practice.listening.chapterDialog.imported') }}
              </span>
            </span>
          </span>
          <Button
            size="small"
            :outlined="row.imported"
            :severity="row.actionSeverity"
            :label="row.actionLabel"
            :aria-label="row.actionName"
            @click="emit('import', row.chapter)"
          />
        </li>
      </ul>
    </PracticeAsyncState>
  </div>
</template>

<style scoped src="./listening-candidates.css"></style>

<style scoped>
.listening-chapters {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.listening-chapters__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
}

.listening-chapters__book {
  flex: 1 1 12rem;
  outline-offset: 2px;
  min-width: 0;
  margin: 0;
  font-size: 0.95rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.listening-chapters__imported {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: var(--color-success-opacity-12);
  color: var(--color-success);
  font-weight: 600;
}
</style>
