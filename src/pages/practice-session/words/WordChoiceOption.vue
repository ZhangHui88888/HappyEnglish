<script setup lang="ts">
/** One option card of a choice step: its hotkey, the part of speech and the meaning. */
import { computed } from 'vue';
import type { WordOption } from 'src/models/practice';

export type WordOptionTone = 'idle' | 'correct' | 'wrong' | 'muted';

const props = defineProps<{
  option: WordOption;
  hotkey: number;
  tone: WordOptionTone;
  disabled: boolean;
}>();
const emit = defineEmits<{ pick: [] }>();

const TONE_ICONS: Partial<Record<WordOptionTone, string>> = {
  correct: 'pi-check-circle',
  wrong: 'pi-times-circle',
};
const icon = computed(() => TONE_ICONS[props.tone]);
</script>

<template>
  <button
    type="button"
    class="word-choice-option"
    :class="`word-choice-option--${tone}`"
    :disabled="disabled"
    @click="emit('pick')"
  >
    <kbd class="word-choice-option__key" aria-hidden="true">{{ hotkey }}</kbd>
    <span class="word-choice-option__body">
      <span v-if="option.pos" class="word-choice-option__pos">{{ option.pos }}</span>
      <span class="word-choice-option__text">{{ option.text }}</span>
    </span>
    <i v-if="icon" class="pi word-choice-option__mark" :class="icon" aria-hidden="true" />
  </button>
</template>

<style scoped>
.word-choice-option {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  min-height: 4.5rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.875rem;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 150ms ease,
    background-color 150ms ease;
}

.word-choice-option:hover:not(:disabled) {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.word-choice-option:disabled {
  cursor: default;
}

.word-choice-option__key {
  flex: 0 0 auto;
  min-width: 1.5rem;
  padding: 0.1rem 0.4rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.375rem;
  color: var(--ui-muted);
  font-family: inherit;
  font-size: 0.8rem;
  text-align: center;
}

.word-choice-option__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

.word-choice-option__pos {
  color: var(--ui-muted);
  font-size: 0.8rem;
  font-style: italic;
}

.word-choice-option__text {
  font-size: calc(1.05rem * var(--word-scale, 1));
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.word-choice-option__mark {
  flex: 0 0 auto;
  font-size: 1.1rem;
}

.word-choice-option--correct {
  border-color: var(--color-success);
  background: var(--color-success-opacity-12);
  color: var(--color-success);
}

.word-choice-option--wrong {
  border-color: var(--color-danger);
  background: var(--color-danger-opacity-15);
  color: var(--color-danger);
}

.word-choice-option--muted {
  opacity: 0.6;
}

@media (prefers-reduced-motion: reduce) {
  .word-choice-option {
    transition: none;
  }
}

/* A touch screen without a keyboard has no keys to press: the key hints would only be noise. */
@media (hover: none) and (pointer: coarse) {
  .word-choice-option__key {
    display: none;
  }
}
</style>
