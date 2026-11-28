<script setup lang="ts">
/** Words per chapter: one of the presets (SPEC 6.2) or any whole number in the allowed range. */
import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import InputNumber from 'primevue/inputnumber';
import { PRACTICE_LIMITS, WORDS_PER_CHAPTER_PRESETS } from 'src/constants/practice';
import BookChoiceGroup from './BookChoiceGroup.vue';
import { isValidWordsPerChapter } from './custom-book-draft';

const props = defineProps<{ modelValue: number }>();

const emit = defineEmits<{ 'update:modelValue': [value: number] }>();

const { t } = useI18n();
const inputId = useId();
const { min, max } = PRACTICE_LIMITS.wordsPerChapter;

const CUSTOM = 'custom';

const isPreset = (value: number): boolean => WORDS_PER_CHAPTER_PRESETS.includes(value);

const custom = ref(!isPreset(props.modelValue));
watch(
  () => props.modelValue,
  (value) => {
    if (!isPreset(value)) custom.value = true;
  },
);

const choice = computed<number | string>(() => (custom.value ? CUSTOM : props.modelValue));
const invalid = computed(() => custom.value && !isValidWordsPerChapter(props.modelValue));

const options = computed(() => [
  ...WORDS_PER_CHAPTER_PRESETS.map((value) => ({ value, label: String(value) })),
  { value: CUSTOM, label: t('practice.books.wordsPerChapter.custom') },
]);

function choose(value: number | string): void {
  custom.value = typeof value !== 'number';
  if (typeof value === 'number') emit('update:modelValue', value);
}

/** The number input clamps to the range; it is empty (`null`) only while nothing is typed. */
function setCustom(value: number | null): void {
  emit('update:modelValue', value ?? Number.NaN);
}
</script>

<template>
  <div class="words-per-chapter">
    <BookChoiceGroup
      :model-value="choice"
      :options="options"
      :legend="t('practice.books.wordsPerChapter.label')"
      @update:model-value="choose"
    />
    <div v-if="custom" class="words-per-chapter__custom">
      <label class="words-per-chapter__label" :for="inputId">
        {{ t('practice.books.wordsPerChapter.customLabel') }}
      </label>
      <InputNumber
        :input-id="inputId"
        :model-value="Number.isNaN(modelValue) ? null : modelValue"
        :min="min"
        :max="max"
        :use-grouping="false"
        :invalid="invalid"
        input-class="words-per-chapter__input"
        @update:model-value="setCustom"
      />
      <small class="words-per-chapter__hint" :class="{ 'words-per-chapter__hint--error': invalid }">
        {{ t('practice.books.wordsPerChapter.range', { min, max }) }}
      </small>
    </div>
  </div>
</template>

<style scoped>
.words-per-chapter {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.words-per-chapter__custom {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.75rem;
}

.words-per-chapter__label {
  color: var(--ui-muted);
  font-size: 0.82rem;
}

.words-per-chapter__custom :deep(.words-per-chapter__input) {
  width: 6.5rem;
}

.words-per-chapter__hint {
  flex-basis: 100%;
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.words-per-chapter__hint--error {
  color: var(--color-danger);
}
</style>
