<script setup lang="ts" generic="T extends string | number">
/** A row of mutually exclusive buttons (accent, plays per word, text size); one is always chosen. */
import SelectButton from 'primevue/selectbutton';

defineProps<{
  modelValue: T;
  options: Array<{ value: T; label: string }>;
  /** Id of the element naming the group. */
  labelledby: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: T] }>();

function onUpdate(value: T | null): void {
  if (value !== null) emit('update:modelValue', value);
}
</script>

<template>
  <SelectButton
    :model-value="modelValue"
    :options="options"
    option-label="label"
    option-value="value"
    :allow-empty="false"
    :aria-labelledby="labelledby"
    @update:model-value="onUpdate"
  />
</template>
