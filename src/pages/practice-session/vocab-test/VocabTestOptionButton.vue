<script setup lang="ts">
/** An answer card of a vocabulary test question, labelled with the number key that picks it. */
defineProps<{
  /** The number key (1–5) shown on the card. */
  hotkey: number;
  text: string;
  /** The answer given earlier (shown when the learner goes back to the question). */
  chosen: boolean;
}>();
const emit = defineEmits<{ choose: [] }>();
</script>

<template>
  <button
    type="button"
    class="vocab-test-option"
    :class="{ 'vocab-test-option--chosen': chosen }"
    :aria-pressed="chosen"
    :aria-keyshortcuts="String(hotkey)"
    @click="emit('choose')"
  >
    <kbd class="vocab-test-option__key" aria-hidden="true">{{ hotkey }}</kbd>
    <span class="vocab-test-option__text">{{ text }}</span>
  </button>
</template>

<style scoped>
.vocab-test-option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 3.25rem;
  padding: 0.7rem 0.9rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.8rem;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    border-color 140ms ease;
}

.vocab-test-option:hover {
  border-color: var(--ui-accent);
  background: var(--white-opacity-4);
}

.vocab-test-option--chosen {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.vocab-test-option__key {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 1.6rem;
  height: 1.6rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.4rem;
  background: var(--white-opacity-6);
  color: var(--ui-muted);
  font-family: inherit;
  font-size: 0.8rem;
  font-weight: 600;
}

.vocab-test-option__text {
  min-width: 0;
  font-size: 1rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  .vocab-test-option {
    transition: none;
  }
}
</style>
