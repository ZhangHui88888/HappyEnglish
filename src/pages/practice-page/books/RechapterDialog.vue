<script setup lang="ts">
/**
 * Re-chapter a word book (SPEC 6.3): chapter size, word order and — for built-in books — which
 * basic-word lists to leave out. Every chapter is rebuilt, so the learner confirms first.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import type { RechapterInput, WordBookDetail, WordOrder } from 'src/models/practice';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { PracticeApi } from 'src/services/practice-api';
import { practiceErrorKey } from 'src/services/practice-error';
import BookChoiceGroup from './BookChoiceGroup.vue';
import BookWarningNote from './BookWarningNote.vue';
import WordsPerChapterField from './WordsPerChapterField.vue';
import { basicSkipTags, orderChoices } from './book-library';
import { isValidWordsPerChapter } from './custom-book-draft';
import { useBookTexts } from './useBookTexts';
import { useBooksFeedback } from './useBooksFeedback';

const props = defineProps<{ visible: boolean; book: WordBookDetail }>();

const emit = defineEmits<{
  'update:visible': [value: boolean];
  rechaptered: [book: WordBookDetail];
}>();

const { t } = useI18n();
const { bookTitle } = usePracticeLabels();
const { orderLabel } = useBookTexts();
const feedback = useBooksFeedback();

const wordsPerChapter = ref(props.book.wordsPerChapter);
const wordOrder = ref<WordOrder>(props.book.wordOrder);
const skipTags = ref<string[]>([...props.book.skipTags]);
const saving = ref(false);
const failure = ref<unknown>(null);

const builtin = computed(() => props.book.kind === 'builtin');
const orders = computed(() =>
  orderChoices(props.book.kind).map((value) => ({ value, label: orderLabel(value) })),
);
const basicTags = computed(() =>
  builtin.value
    ? basicSkipTags(props.book.examTag).map((tag) => ({
        tag,
        label: t('practice.books.rechapter.skipTag', {
          list: bookTitle({ id: 0, kind: 'builtin', title: tag, builtinKey: tag }),
        }),
      }))
    : [],
);
const valid = computed(() => isValidWordsPerChapter(wordsPerChapter.value));

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return;
    wordsPerChapter.value = props.book.wordsPerChapter;
    wordOrder.value = props.book.wordOrder;
    skipTags.value = [...props.book.skipTags];
    failure.value = null;
  },
);

/**
 * Escape and a click outside close the dialog even when it is not `closable`: while the request
 * runs the dialog stays open, so its outcome (or failure) is never lost.
 */
function onVisibleChange(next: boolean): void {
  if (!next && saving.value) return;
  emit('update:visible', next);
}

/** `skipTags` only when the book offers basic-word lists; omitted, the server keeps the current ones. */
function request(): RechapterInput {
  const allowed = new Set(basicTags.value.map((entry) => entry.tag));
  return {
    wordsPerChapter: wordsPerChapter.value,
    wordOrder: wordOrder.value,
    ...(allowed.size > 0 ? { skipTags: skipTags.value.filter((tag) => allowed.has(tag)) } : {}),
  };
}

async function apply(): Promise<void> {
  if (!valid.value || saving.value) return;
  const confirmed = await feedback.confirmAction({
    header: t('practice.books.rechapter.confirmHeader'),
    message: t('practice.books.rechapter.confirmMessage'),
    acceptLabel: t('practice.books.rechapter.accept'),
  });
  if (!confirmed) return;
  saving.value = true;
  failure.value = null;
  try {
    const { book } = await PracticeApi.rechapterBook(props.book.id, request());
    feedback.success(t('practice.books.rechapter.done', { count: book.chapterCount }));
    emit('rechaptered', book);
    emit('update:visible', false);
  } catch (error) {
    failure.value = error;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    :header="t('practice.books.rechapter.title')"
    desktop-width="34rem"
    tablet-width="min(34rem, 94vw)"
    tablet-height="auto"
    sheet-min-height="auto"
    :closable="!saving"
    @update:visible="onVisibleChange"
  >
    <div class="rechapter">
      <WordsPerChapterField v-model="wordsPerChapter" />
      <BookChoiceGroup
        v-model="wordOrder"
        :options="orders"
        :legend="t('practice.books.rechapter.order')"
      />
      <fieldset v-if="basicTags.length > 0" class="rechapter__skip">
        <legend class="rechapter__legend">{{ t('practice.books.rechapter.skip') }}</legend>
        <label v-for="entry in basicTags" :key="entry.tag" class="rechapter__check">
          <Checkbox v-model="skipTags" :value="entry.tag" />
          <span>{{ entry.label }}</span>
        </label>
        <small class="rechapter__note">
          {{ t('practice.books.rechapter.skippedNow', { count: book.skippedWords }) }}
        </small>
      </fieldset>
      <BookWarningNote :text="t('practice.books.rechapter.warning')" />
      <p v-if="failure" class="rechapter__error" role="alert">{{ t(practiceErrorKey(failure)) }}</p>
    </div>
    <template #footer>
      <Button
        text
        :label="t('practice.common.actions.cancel')"
        :disabled="saving"
        @click="emit('update:visible', false)"
      />
      <Button
        icon="pi pi-check"
        :label="t('practice.books.rechapter.accept')"
        :disabled="!valid"
        :loading="saving"
        @click="apply"
      />
    </template>
  </AdaptiveDialog>
</template>

<style scoped>
.rechapter {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  color: rgb(var(--ui-ink));
}

.rechapter__skip {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.rechapter__legend {
  margin-bottom: 0.4rem;
  padding: 0;
  font-size: 0.85rem;
  font-weight: 600;
}

.rechapter__check {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.86rem;
  cursor: pointer;
}

.rechapter__note {
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.rechapter__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.85rem;
}
</style>
