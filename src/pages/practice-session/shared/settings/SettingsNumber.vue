<script setup lang="ts">
/** A whole-number input with named − / + buttons over a `PRACTICE_LIMITS` range. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import InputNumber from 'primevue/inputnumber';
import type { PracticeRange } from 'src/constants/practice';

withDefaults(
  defineProps<{
    modelValue: number;
    range: PracticeRange;
    inputId: string;
    disabled?: boolean | undefined;
  }>(),
  { disabled: false },
);

const emit = defineEmits<{ 'update:modelValue': [value: number] }>();

const { t } = useI18n();

/** PrimeVue hides its step buttons from assistive technology; these ones are named instead. */
const buttons = computed(() => {
  const named = (label: string) => ({ 'aria-hidden': 'false', 'aria-label': label, title: label });
  return {
    incrementButton: named(t('practice.settings.number.increase')),
    decrementButton: named(t('practice.settings.number.decrease')),
  };
});

function onUpdate(value: number | null): void {
  if (typeof value === 'number') emit('update:modelValue', value);
}
</script>

<template>
  <InputNumber
    class="settings-number"
    :model-value="modelValue"
    :input-id="inputId"
    :min="range.min"
    :max="range.max"
    :step="range.step"
    :disabled="disabled"
    :allow-empty="false"
    show-buttons
    button-layout="horizontal"
    :pt="buttons"
    @update:model-value="onUpdate"
  >
    <template #incrementicon>
      <i class="pi pi-plus" aria-hidden="true" />
    </template>
    <template #decrementicon>
      <i class="pi pi-minus" aria-hidden="true" />
    </template>
  </InputNumber>
</template>

<style scoped>
.settings-number :deep(.p-inputnumber-input) {
  width: 4rem;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
</style>
