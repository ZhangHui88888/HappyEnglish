<script setup lang="ts">
/** Fields of the custom word book editor; every change is emitted as a new draft. */
import { computed, nextTick, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import BookWarningNote from './BookWarningNote.vue';
import ChapterBlockEditor from './ChapterBlockEditor.vue';
import WordsPerChapterField from './WordsPerChapterField.vue';
import {
  draftLineCount,
  draftProblems,
  moveBlock,
  newBlock,
  type ChapterBlockDraft,
  type CustomBookDraft,
} from './custom-book-draft';

const props = defineProps<{
  draft: CustomBookDraft;
  /** Problems are shown once the learner tried to save. */
  showProblems: boolean;
  editing: boolean;
}>();

const emit = defineEmits<{ 'update:draft': [draft: CustomBookDraft] }>();

const { t } = useI18n();
const titleId = useId();
const descriptionId = useId();
const wordsHeadingId = useId();

const problems = computed(() => (props.showProblems ? draftProblems(props.draft) : []));
const titleProblem = computed(() => problems.value.includes('title'));
const wordsProblem = computed(() => problems.value.includes('words'));
const totalLines = computed(() => draftLineCount(props.draft));

const update = (patch: Partial<CustomBookDraft>): void => {
  emit('update:draft', { ...props.draft, ...patch });
};

const setBlock = (index: number, block: ChapterBlockDraft): void => {
  update({ blocks: props.draft.blocks.map((current, at) => (at === index ? block : current)) });
};

type BlockEditor = InstanceType<typeof ChapterBlockEditor>;
/** The mounted block editors by block key, to move the focus after a block moved or left. */
const editors = new Map<number, BlockEditor>();
const setEditor = (key: number, editor: unknown): void => {
  if (editor) editors.set(key, editor as BlockEditor);
  else editors.delete(key);
};

/** Reordering moves the focused button out of the page for a moment: focus it again. */
async function moveBlockAt(index: number, offset: -1 | 1): Promise<void> {
  const moved = props.draft.blocks[index];
  update({ blocks: moveBlock(props.draft.blocks, index, offset) });
  await nextTick();
  if (moved) editors.get(moved.key)?.focusMove(offset);
}

async function removeBlock(index: number): Promise<void> {
  update({ blocks: props.draft.blocks.filter((_block, at) => at !== index) });
  await nextTick();
  const blocks = props.draft.blocks;
  const next = blocks[Math.min(index, blocks.length - 1)];
  if (next) editors.get(next.key)?.focusTitle();
}
</script>

<template>
  <div class="custom-book-form">
    <BookWarningNote v-if="editing" :text="t('practice.books.editor.editWarning')" />
    <div class="custom-book-form__field">
      <label class="custom-book-form__label" :for="titleId">
        {{ t('practice.common.labels.title') }}
      </label>
      <InputText
        :id="titleId"
        :model-value="draft.title"
        :maxlength="PRACTICE_LIMITS.bookTitleLength"
        :invalid="titleProblem"
        :placeholder="t('practice.books.editor.titlePlaceholder')"
        @update:model-value="(value) => update({ title: value ?? '' })"
      />
      <small v-if="titleProblem" class="custom-book-form__error">
        {{ t('practice.books.editor.errors.title') }}
      </small>
    </div>
    <div class="custom-book-form__field">
      <label class="custom-book-form__label" :for="descriptionId">
        {{ t('practice.books.editor.description') }}
      </label>
      <Textarea
        :id="descriptionId"
        :model-value="draft.description"
        rows="2"
        :maxlength="PRACTICE_LIMITS.bookDescriptionLength"
        @update:model-value="(value) => update({ description: value ?? '' })"
      />
    </div>
    <WordsPerChapterField
      :model-value="draft.wordsPerChapter"
      @update:model-value="(value) => update({ wordsPerChapter: value })"
    />
    <section class="custom-book-form__blocks" :aria-labelledby="wordsHeadingId">
      <h3 :id="wordsHeadingId" class="custom-book-form__label">
        {{ t('practice.books.editor.words') }}
      </h3>
      <p class="custom-book-form__hint">{{ t('practice.books.editor.hint') }}</p>
      <ChapterBlockEditor
        v-for="(block, index) in draft.blocks"
        :key="block.key"
        :ref="(editor) => setEditor(block.key, editor)"
        :block="block"
        :index="index"
        :count="draft.blocks.length"
        @update:block="(next) => setBlock(index, next)"
        @move="(offset) => void moveBlockAt(index, offset)"
        @remove="void removeBlock(index)"
      />
      <div class="custom-book-form__blocks-foot">
        <Button
          text
          size="small"
          icon="pi pi-plus"
          :label="t('practice.books.editor.addBlock')"
          @click="update({ blocks: [...draft.blocks, newBlock()] })"
        />
        <span class="custom-book-form__total" :class="{ 'custom-book-form__error': wordsProblem }">
          {{ t('practice.books.editor.totalLines', { count: totalLines }) }}
        </span>
      </div>
      <small v-if="wordsProblem" class="custom-book-form__error">
        {{ t('practice.books.editor.errors.words') }}
      </small>
    </section>
  </div>
</template>

<style scoped>
.custom-book-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  color: rgb(var(--ui-ink));
}

.custom-book-form__field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.custom-book-form__label {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
}

.custom-book-form__hint {
  margin: -0.4rem 0 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
  line-height: 1.5;
}

.custom-book-form__blocks {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.custom-book-form__blocks-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.custom-book-form__total {
  color: var(--ui-muted);
  font-size: 0.82rem;
}

.custom-book-form__error {
  color: var(--color-danger);
  font-size: 0.8rem;
}
</style>
