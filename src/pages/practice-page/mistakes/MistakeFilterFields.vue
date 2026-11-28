<script setup lang="ts">
/** The mistake book's detailed filters: last mode, minimum mistakes, date range, book and chapter. */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import InputText from 'primevue/inputtext';
import Select from 'primevue/select';
import PracticeChapterPicker from 'src/components/practice/PracticeChapterPicker.vue';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { WORD_STEP_MODES } from 'src/constants/practice';
import type { WordChapterRef } from 'src/models/practice';
import type { MistakeFilters } from './mistake-filters';

const props = defineProps<{ filters: MistakeFilters }>();

const emit = defineEmits<{ patch: [patch: Partial<MistakeFilters>] }>();

/** Choices of "wrong at least"; every word in the mistake book was wrong at least once. */
const MIN_WRONG_CHOICES = [2, 3, 5, 10];
/** The select shows `''` as "nothing chosen", so "any mode" needs a value of its own. */
const ANY_MODE = 'any';

const { t } = useI18n();
const { modeLabel } = usePracticeLabels();
const ids = { mode: useId(), minWrong: useId(), from: useId(), to: useId(), book: useId() };

const modeValue = computed(() => props.filters.mode || ANY_MODE);

const modeOptions = computed(() => [
  { value: ANY_MODE, label: t('practice.mistakes.filters.anyMode') },
  ...WORD_STEP_MODES.map((mode) => ({ value: mode, label: modeLabel(mode) })),
]);

const countOptions = computed(() => [
  { value: 0, label: t('practice.mistakes.filters.anyCount') },
  ...MIN_WRONG_CHOICES.map((count) => ({
    value: count,
    label: t('practice.mistakes.filters.minWrongValue', { count }),
  })),
]);

function setMode(value: unknown): void {
  const mode = WORD_STEP_MODES.find((candidate) => candidate === value);
  emit('patch', { mode: mode ?? '' });
}

function setMinWrong(value: unknown): void {
  emit('patch', { minWrong: typeof value === 'number' ? value : 0 });
}

function setBook(bookId: number | undefined): void {
  emit('patch', { bookId });
}

function setChapters(chapters: WordChapterRef[]): void {
  emit('patch', { chapters });
}
</script>

<template>
  <div class="mistake-filter-fields">
    <div class="mistake-filter-fields__field">
      <span :id="ids.mode" class="mistake-filter-fields__label">{{
        t('practice.mistakes.filters.mode')
      }}</span>
      <Select
        :model-value="modeValue"
        :options="modeOptions"
        option-label="label"
        option-value="value"
        :aria-labelledby="ids.mode"
        @update:model-value="setMode"
      />
    </div>
    <div class="mistake-filter-fields__field">
      <span :id="ids.minWrong" class="mistake-filter-fields__label">{{
        t('practice.mistakes.filters.minWrong')
      }}</span>
      <Select
        :model-value="filters.minWrong"
        :options="countOptions"
        option-label="label"
        option-value="value"
        :aria-labelledby="ids.minWrong"
        @update:model-value="setMinWrong"
      />
    </div>
    <div class="mistake-filter-fields__field">
      <label :for="ids.from" class="mistake-filter-fields__label">{{
        t('practice.mistakes.filters.from')
      }}</label>
      <InputText
        :id="ids.from"
        type="date"
        :model-value="filters.from"
        :max="filters.to || undefined"
        @update:model-value="emit('patch', { from: $event ?? '' })"
      />
    </div>
    <div class="mistake-filter-fields__field">
      <label :for="ids.to" class="mistake-filter-fields__label">{{
        t('practice.mistakes.filters.to')
      }}</label>
      <InputText
        :id="ids.to"
        type="date"
        :model-value="filters.to"
        :min="filters.from || undefined"
        @update:model-value="emit('patch', { to: $event ?? '' })"
      />
    </div>
    <div class="mistake-filter-fields__field mistake-filter-fields__field--wide">
      <span :id="ids.book" class="mistake-filter-fields__label">{{
        t('practice.mistakes.filters.bookChapter')
      }}</span>
      <div role="group" :aria-labelledby="ids.book">
        <PracticeChapterPicker
          :book-id="filters.bookId"
          :chapters="filters.chapters"
          @update:book-id="setBook"
          @update:chapters="setChapters"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.mistake-filter-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
  gap: 0.75rem 1rem;
  padding: 0.85rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-panel);
}

.mistake-filter-fields__field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 0;
}

.mistake-filter-fields__field--wide {
  grid-column: 1 / -1;
}

.mistake-filter-fields__label {
  color: var(--ui-muted);
  font-size: 0.78rem;
  font-weight: 600;
}

/* The select's focusable part is a span, which the app-wide focus outline does not cover. */
.mistake-filter-fields :deep(.p-select:has(.p-select-label:focus-visible)) {
  outline: 2px solid var(--ui-accent);
  outline-offset: 2px;
}
</style>
