<script setup lang="ts">
/** Checkbox of a word list (one row, or "select all"), coloured with the theme tokens. */
import Checkbox from 'primevue/checkbox';

withDefaults(
  defineProps<{
    checked: boolean;
    /** Accessible name of the box. */
    label: string;
    indeterminate?: boolean | undefined;
    inputId?: string | undefined;
  }>(),
  { indeterminate: false, inputId: undefined },
);

const emit = defineEmits<{ change: [checked: boolean] }>();
</script>

<template>
  <Checkbox
    class="word-checkbox"
    binary
    :model-value="checked"
    :indeterminate="indeterminate"
    :aria-label="label"
    :input-id="inputId"
    @update:model-value="emit('change', $event === true)"
  />
</template>

<style scoped>
.word-checkbox {
  --p-checkbox-background: var(--ui-card);
  --p-checkbox-border-color: var(--ui-border);
  --p-checkbox-hover-border-color: var(--ui-accent);
  --p-checkbox-focus-border-color: var(--ui-accent);
  --p-checkbox-checked-background: var(--ui-button);
  --p-checkbox-checked-border-color: var(--ui-button);
  --p-checkbox-checked-hover-background: var(--ui-button);
  --p-checkbox-checked-hover-border-color: var(--ui-button);
  --p-checkbox-checked-focus-border-color: var(--ui-button);
  --p-checkbox-icon-color: rgb(var(--ui-ink));
  --p-checkbox-icon-checked-color: var(--ui-button-text);
  --p-checkbox-icon-checked-hover-color: var(--ui-button-text);
  --p-checkbox-focus-ring-color: var(--ui-accent);
  flex: 0 0 auto;
}

@media (prefers-reduced-motion: reduce) {
  .word-checkbox :deep(.p-checkbox-box),
  .word-checkbox :deep(.p-checkbox-icon) {
    transition: none;
  }
}
</style>
