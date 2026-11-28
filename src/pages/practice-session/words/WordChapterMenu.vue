<script setup lang="ts">
/**
 * The chapter switcher of a chapter session (SPEC 6.9): the chapters of the book, loaded when
 * the popover first opens; picking another one opens its unfinished session or starts a new
 * session of that chapter (SPEC §7 launch rule).
 */
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { WordBookChapter } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import WordPickerList, { type PickerItem } from './WordPickerList.vue';
import WordPickerPopover from './WordPickerPopover.vue';

const props = defineProps<{ bookId: number; chapterId: number; busy: boolean }>();
const emit = defineEmits<{ select: [chapterId: number, sessionId: number | undefined] }>();

const { t } = useI18n();
const { chapterTitle } = usePracticeLabels();
const picker = useTemplateRef<{ hide: () => void }>('popover');
const book = useAsyncResource(() => PracticeApi.getBook(props.bookId), { immediate: false });

const label = computed(() => t('practice.session.toolbar.chapter'));
const chapters = computed(() => book.data.value?.book.chapters ?? []);

/** Its size, or how far its unfinished session got. */
function hintOf(chapter: WordBookChapter): string {
  if (chapter.unfinishedSessionId === undefined) {
    return t('practice.common.units.words', { count: chapter.wordCount });
  }
  return t('practice.session.toolbar.unfinished', {
    done: chapter.unfinishedCompleted ?? 0,
    total: chapter.unfinishedTotal ?? chapter.wordCount,
  });
}

const items = computed<PickerItem[]>(() =>
  chapters.value.map((chapter) => ({
    id: chapter.id,
    label: chapterTitle(chapter),
    hint: hintOf(chapter),
    current: chapter.id === props.chapterId,
    disabled: props.busy,
  })),
);

/** The first opening loads the chapters; later ones only retry a failed load. */
function load(): void {
  if (book.loading.value || (book.data.value && !book.error.value)) return;
  void book.reload();
}

function select(id: number | string): void {
  picker.value?.hide();
  const chapter = chapters.value.find((candidate) => candidate.id === id);
  if (chapter) emit('select', chapter.id, chapter.unfinishedSessionId);
}
</script>

<template>
  <WordPickerPopover ref="popover" icon="pi pi-book" :label="label" :disabled="busy" @open="load">
    <PracticeAsyncState
      :loading="book.loading.value"
      :error="book.error.value"
      :empty="items.length === 0"
      @retry="book.reload()"
    >
      <WordPickerList :items="items" :label="label" @select="select" />
    </PracticeAsyncState>
  </WordPickerPopover>
</template>
