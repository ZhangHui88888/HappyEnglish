<script setup lang="ts">
/** A slider over a `PRACTICE_LIMITS` range with its current value written next to it. */
import Slider from 'primevue/slider';
import type { PracticeRange } from 'src/constants/practice';

defineProps<{
  modelValue: number;
  range: PracticeRange;
  /** The value as the learner reads it ("1.25×", "50%"). */
  valueText: string;
  /** Id of the element naming the slider. */
  labelledby: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: number] }>();

function onUpdate(value: number | number[]): void {
  if (typeof value === 'number') emit('update:modelValue', value);
}
</script>

<template>
  <div class="settings-slider">
    <Slider
      class="settings-slider__track"
      :model-value="modelValue"
      :min="range.min"
      :max="range.max"
      :step="range.step"
      :aria-labelledby="labelledby"
      @update:model-value="onUpdate"
    />
    <output class="settings-slider__value">{{ valueText }}</output>
  </div>
</template>

<style scoped>
/*
 * A fixed width: the field's control box takes the width of its content, so a percentage here
 * would have nothing to refer to and squeeze the track to nothing.
 */
.settings-slider {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  width: 15rem;
  max-width: 100%;
}

.settings-slider__track {
  flex: 1 1 auto;
  min-width: 0;
}

.settings-slider__value {
  flex: 0 0 3.5rem;
  color: rgb(var(--ui-ink));
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  text-align: end;
}
</style>
