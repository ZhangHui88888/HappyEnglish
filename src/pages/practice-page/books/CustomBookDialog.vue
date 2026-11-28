<script setup lang="ts">
/**
 * Create or edit a custom word book. Editing loads the stored submission and replaces the whole
 * book on save; closing with unsaved edits asks first. After saving, anything worth reading
 * (duplicates, unreadable lines, words missing from the dictionary) is shown before going on.
 */
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import type { WordBookSaveResult } from 'src/models/practice';
import { practiceErrorKey } from 'src/services/practice-error';
import CustomBookForm from './CustomBookForm.vue';
import CustomBookSummary from './CustomBookSummary.vue';
import { hasSaveReport } from './custom-book-draft';
import { useCustomBookEditor } from './useCustomBookEditor';

const props = withDefaults(
  defineProps<{
    visible: boolean;
    /** The custom book to edit; create a new one when omitted. */
    bookId?: number | undefined;
  }>(),
  { bookId: undefined },
);

const emit = defineEmits<{
  'update:visible': [value: boolean];
  saved: [result: WordBookSaveResult];
  /** A new book was created and the learner goes on to it. */
  open: [bookId: number];
}>();

const { t } = useI18n();
const editor = useCustomBookEditor({
  bookId: () => props.bookId,
  onSaved: (result) => emit('saved', result),
});
const { draft, source, ready, submitted, saving, saveError, result, editing } = editor;
const sourceLoading = source.loading;
const sourceError = source.error;

watch(
  () => props.visible,
  (visible) => {
    if (visible) void editor.open();
  },
  { immediate: true },
);

const header = computed(() => {
  if (result.value) return t('practice.books.summary.title');
  return t(editing.value ? 'practice.books.editor.editTitle' : 'practice.books.editor.createTitle');
});

const finishLabel = computed(() =>
  t(editing.value ? 'practice.common.actions.done' : 'practice.books.summary.open'),
);

function finish(saved: WordBookSaveResult | null): void {
  emit('update:visible', false);
  if (saved && !editing.value) emit('open', saved.book.id);
}

async function requestClose(): Promise<void> {
  if (saving.value) return;
  if (result.value === null && !(await editor.confirmDiscard())) return;
  emit('update:visible', false);
}

function onVisibleChange(next: boolean): void {
  if (!next) void requestClose();
}

async function submit(): Promise<void> {
  const saved = await editor.save();
  if (saved && !hasSaveReport(saved)) finish(saved);
}
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    :header="header"
    desktop-width="44rem"
    tablet-width="min(44rem, 94vw)"
    tablet-height="auto"
    :closable="!saving"
    @update:visible="onVisibleChange"
  >
    <CustomBookSummary v-if="result" :result="result" />
    <PracticeAsyncState
      v-else
      :loading="editing && sourceLoading"
      :error="editing ? sourceError : undefined"
      @retry="editor.open"
    >
      <CustomBookForm v-model:draft="draft" :show-problems="submitted" :editing="editing" />
      <p v-if="saveError" class="custom-book-dialog__error" role="alert">
        {{ t(practiceErrorKey(saveError)) }}
      </p>
    </PracticeAsyncState>
    <template #footer>
      <Button v-if="result" :label="finishLabel" icon="pi pi-arrow-right" @click="finish(result)" />
      <template v-else>
        <Button
          text
          :label="t('practice.common.actions.cancel')"
          :disabled="saving"
          @click="requestClose"
        />
        <Button
          icon="pi pi-check"
          :label="t('practice.common.actions.save')"
          :loading="saving"
          :disabled="!ready"
          @click="submit"
        />
      </template>
    </template>
  </AdaptiveDialog>
</template>

<style scoped>
.custom-book-dialog__error {
  margin: 1rem 0 0;
  padding: 0.6rem 0.75rem;
  border-radius: 10px;
  background: var(--color-danger-opacity-15);
  color: var(--color-danger);
  font-size: 0.85rem;
  line-height: 1.5;
}
</style>
