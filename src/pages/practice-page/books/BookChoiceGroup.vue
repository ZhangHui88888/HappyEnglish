<script setup lang="ts" generic="T extends string | number">
/**
 * A row of mutually exclusive choices drawn as pills. Native radio inputs keep the keyboard
 * behaviour of a radio group (Tab into it, arrow keys between choices).
 */
import { useId } from 'vue';

defineProps<{
  modelValue: T | undefined;
  options: ReadonlyArray<{ value: T; label: string }>;
  legend: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: T] }>();

const name = useId();
</script>

<template>
  <fieldset class="book-choice-group">
    <legend class="book-choice-group__legend">{{ legend }}</legend>
    <div class="book-choice-group__options">
      <label v-for="option in options" :key="option.value" class="book-choice-group__option">
        <input
          class="book-choice-group__input"
          type="radio"
          :name="name"
          :value="option.value"
          :checked="option.value === modelValue"
          @change="emit('update:modelValue', option.value)"
        />
        <span class="book-choice-group__pill">{{ option.label }}</span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.book-choice-group {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.book-choice-group__legend {
  margin-bottom: 0.4rem;
  padding: 0;
  color: rgb(var(--ui-ink));
  font-size: 0.85rem;
  font-weight: 600;
}

.book-choice-group__options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.book-choice-group__option {
  position: relative;
  cursor: pointer;
}

.book-choice-group__input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.book-choice-group__pill {
  display: inline-block;
  padding: 0.3rem 0.8rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
  font-size: 0.85rem;
  line-height: 1.4;
}

.book-choice-group__option:hover .book-choice-group__pill {
  border-color: var(--ui-accent);
}

.book-choice-group__input:checked + .book-choice-group__pill {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
  font-weight: 600;
}

.book-choice-group__input:focus-visible + .book-choice-group__pill {
  outline: 2px solid var(--ui-accent);
  outline-offset: 2px;
}
</style>
