<script setup lang="ts">
/**
 * A button of the listening session with its keyboard shortcut shown beside the label (not on
 * touch screens, which have no keyboard). Every other attribute (severity, outlined, disabled,
 * click) goes to the PrimeVue button.
 */
import Button from 'primevue/button';

defineProps<{
  /** PrimeIcons name without the `pi` prefix class, e.g. `pi-replay`. */
  icon: string;
  label: string;
  /** Key label from `useShortcutLabel`; nothing is shown when empty. */
  hint?: string | undefined;
}>();
</script>

<template>
  <Button class="listening-key-button">
    <i class="pi" :class="icon" aria-hidden="true" />
    <span>{{ label }}</span>
    <kbd v-if="hint" class="listening-key-button__key">{{ hint }}</kbd>
  </Button>
</template>

<style scoped>
.listening-key-button {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

.listening-key-button__key {
  padding: 0.05rem 0.35rem;
  border: 1px solid currentColor;
  border-radius: 4px;
  font-family: inherit;
  font-size: 0.7rem;
  line-height: 1.3;
  opacity: 0.7;
}

@media (hover: none) and (pointer: coarse) {
  .listening-key-button__key {
    display: none;
  }
}
</style>
