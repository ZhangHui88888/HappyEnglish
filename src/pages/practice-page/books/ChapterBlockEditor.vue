<script setup lang="ts">
/** One chapter block of a custom word book: optional title, the pasted words and their line count. */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { countLines, type ChapterBlockDraft } from './custom-book-draft';

const props = defineProps<{ block: ChapterBlockDraft; index: number; count: number }>();

const emit = defineEmits<{
  'update:block': [block: ChapterBlockDraft];
  move: [offset: -1 | 1];
  remove: [];
}>();

const { t } = useI18n();

/** Sample lines shown in an empty block (data passed into the translated hint). */
const EXAMPLE_LINES = 'abandon 放弃\ncommittee\nlook forward to';

const number = computed(() => props.index + 1);
const lines = computed(() => countLines(props.block.text));
const isLast = computed(() => props.index === props.count - 1);

function setTitle(value: string | undefined): void {
  emit('update:block', { ...props.block, title: value ?? '' });
}

function setText(value: string | undefined): void {
  emit('update:block', { ...props.block, text: value ?? '' });
}

const root = ref<HTMLFieldSetElement | null>(null);
const control = <T extends HTMLElement>(name: string): T | null =>
  root.value?.querySelector<T>(`.chapter-block__${name}`) ?? null;

/**
 * After the block moved, focus stays on its move buttons so the learner can go on moving it: the
 * same direction, or the other one once the block reached the first or last place.
 */
function focusMove(offset: -1 | 1): void {
  const order = offset < 0 ? ['move-up', 'move-down'] : ['move-down', 'move-up'];
  const buttons = order.map((name) => control<HTMLButtonElement>(name));
  buttons.find((button) => button !== null && !button.disabled)?.focus();
}

/** Focus after the block before it was removed: this block's title field. */
function focusTitle(): void {
  control<HTMLInputElement>('title')?.focus();
}

defineExpose({ focusMove, focusTitle });
</script>

<template>
  <fieldset ref="root" class="chapter-block">
    <legend class="chapter-block__legend">
      {{ t('practice.common.chapterNumber', { n: number }) }}
    </legend>
    <div class="chapter-block__head">
      <InputText
        class="chapter-block__title"
        :model-value="block.title"
        :maxlength="PRACTICE_LIMITS.bookTitleLength"
        :placeholder="t('practice.books.editor.blockTitle')"
        :aria-label="t('practice.books.editor.blockTitleLabel', { n: number })"
        @update:model-value="setTitle"
      />
      <div class="chapter-block__tools">
        <Button
          class="chapter-block__move-up"
          text
          rounded
          size="small"
          icon="pi pi-arrow-up"
          :disabled="index === 0"
          :aria-label="t('practice.books.editor.moveUp', { n: number })"
          @click="emit('move', -1)"
        />
        <Button
          class="chapter-block__move-down"
          text
          rounded
          size="small"
          icon="pi pi-arrow-down"
          :disabled="isLast"
          :aria-label="t('practice.books.editor.moveDown', { n: number })"
          @click="emit('move', 1)"
        />
        <Button
          text
          rounded
          size="small"
          severity="danger"
          icon="pi pi-trash"
          :disabled="count === 1"
          :aria-label="t('practice.books.editor.removeBlock', { n: number })"
          @click="emit('remove')"
        />
      </div>
    </div>
    <Textarea
      class="chapter-block__text"
      :model-value="block.text"
      rows="6"
      lang="en"
      spellcheck="false"
      autocapitalize="off"
      :placeholder="t('practice.books.editor.blockPlaceholder', { example: EXAMPLE_LINES })"
      :aria-label="t('practice.books.editor.blockText', { n: number })"
      @update:model-value="setText"
    />
    <span class="chapter-block__count">
      {{ t('practice.books.editor.lineCount', { count: lines }) }}
    </span>
  </fieldset>
</template>

<style scoped>
.chapter-block {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
  margin: 0;
  padding: 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--white-opacity-3);
}

.chapter-block__legend {
  padding: 0 0.3rem;
  color: var(--ui-muted);
  font-size: 0.78rem;
  font-weight: 600;
}

.chapter-block__head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.chapter-block__title {
  flex: 1 1 auto;
  min-width: 0;
}

.chapter-block__tools {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
}

.chapter-block__text {
  width: 100%;
  min-height: 8rem;
  font-family: 'JetBrains Mono', Consolas, monospace;
  font-size: 0.88rem;
  line-height: 1.5;
  resize: vertical;
}

.chapter-block__count {
  align-self: flex-end;
  color: var(--ui-muted);
  font-size: 0.78rem;
}
</style>
