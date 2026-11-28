<script setup lang="ts">
/** Progress bar of a word book or chapter (value 0–100) with an accessible name. */
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{ value: number; label: string; thin?: boolean | undefined }>(),
  { thin: false },
);

const percent = computed(() => Math.round(Math.min(100, Math.max(0, props.value))));
</script>

<template>
  <div
    class="book-progress"
    :class="{ 'book-progress--thin': thin }"
    role="progressbar"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="percent"
    :aria-label="label"
  >
    <span class="book-progress__fill" :style="{ width: `${percent}%` }" />
  </div>
</template>

<style scoped>
.book-progress {
  overflow: hidden;
  height: 0.4rem;
  border-radius: 999px;
  background: var(--white-opacity-10);
}

.book-progress--thin {
  height: 0.25rem;
}

.book-progress__fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--ui-accent);
  transition: width 0.3s ease;
}

@media (prefers-reduced-motion: reduce) {
  .book-progress__fill {
    transition: none;
  }
}
</style>
