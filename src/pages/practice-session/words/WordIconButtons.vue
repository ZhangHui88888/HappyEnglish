<script setup lang="ts">
/** A row of icon buttons with tooltips (toolbar, action bar); toggles carry `aria-pressed`. */
import Button from 'primevue/button';

export interface IconButtonItem {
  id: string;
  icon: string;
  label: string;
  /** Toggle state; leave it out for a plain button. */
  pressed?: boolean | undefined;
  disabled?: boolean | undefined;
}

defineProps<{ items: readonly IconButtonItem[] }>();
const emit = defineEmits<{ press: [id: string] }>();
</script>

<template>
  <Button
    v-for="item in items"
    :key="item.id"
    v-tooltip.bottom="item.label"
    :icon="item.icon"
    text
    rounded
    class="word-icon-button"
    :class="{ 'word-icon-button--on': item.pressed }"
    :aria-label="item.label"
    :aria-pressed="item.pressed"
    :disabled="item.disabled"
    @click="emit('press', item.id)"
  />
</template>

<style scoped>
.word-icon-button {
  color: var(--ui-muted);
}

.word-icon-button--on {
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
}
</style>
