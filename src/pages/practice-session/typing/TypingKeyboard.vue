<script setup lang="ts">
/**
 * On-screen US keyboard: the key of the next character lights up, and so does the Shift to
 * hold for capitals and symbols. Decorative for screen readers: the text shows the next
 * character as well.
 */
import { computed } from 'vue';
import {
  keyHintFor,
  US_KEYBOARD_ROWS,
  type KeyboardKey,
} from 'src/services/practice/typing/typing-keyboard';

const props = defineProps<{ nextCharacter?: string | undefined }>();

const hint = computed(() => keyHintFor(props.nextCharacter));

const keyClass = (key: KeyboardKey): Record<string, boolean> => ({
  'typing-keyboard__key--next': hint.value?.keyId === key.id,
  'typing-keyboard__key--shift': hint.value?.shiftId === key.id,
  'typing-keyboard__key--home': key.home === true,
  'typing-keyboard__key--space': key.id === 'Space',
});

/** Keys share a row by their width; the space bar keeps a fixed share (see the CSS). */
const keyStyle = (key: KeyboardKey): Record<string, string> =>
  key.id === 'Space' ? {} : { flexGrow: String(key.width) };
</script>

<template>
  <div class="typing-keyboard" aria-hidden="true">
    <div v-for="(row, index) in US_KEYBOARD_ROWS" :key="index" class="typing-keyboard__row">
      <span
        v-for="key in row"
        :key="key.id"
        class="typing-keyboard__key"
        :class="keyClass(key)"
        :style="keyStyle(key)"
        :data-key="key.id"
      >
        <span v-if="key.shiftLabel" class="typing-keyboard__shift">{{ key.shiftLabel }}</span>
        <span>{{ key.label }}</span>
      </span>
    </div>
  </div>
</template>

<style scoped>
.typing-keyboard {
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
  width: 100%;
  max-width: 46rem;
  margin: 0 auto;
  user-select: none;
}

.typing-keyboard__row {
  display: flex;
  justify-content: center;
  gap: 0.28rem;
}

.typing-keyboard__key {
  position: relative;
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 0;
  height: 2.35rem;
  border: 1px solid var(--ui-border);
  border-radius: 7px;
  background: var(--ui-panel);
  color: var(--ui-muted);
  font-size: 0.78rem;
  line-height: 1.05;
  transition:
    background-color 90ms ease,
    color 90ms ease;
}

.typing-keyboard__shift {
  font-size: 0.66rem;
  opacity: 0.8;
}

.typing-keyboard__key--space {
  flex: 0 0 40%;
}

.typing-keyboard__key--home::after {
  position: absolute;
  bottom: 0.3rem;
  width: 0.5rem;
  height: 2px;
  border-radius: 1px;
  background: currentColor;
  content: '';
}

.typing-keyboard__key--shift {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
}

.typing-keyboard__key--next {
  border-color: var(--ui-accent);
  background: var(--ui-accent);
  color: var(--ui-bg);
  font-weight: 650;
}

@media (max-width: 600px) {
  .typing-keyboard,
  .typing-keyboard__row {
    gap: 0.18rem;
  }

  .typing-keyboard__key {
    height: 1.85rem;
    border-radius: 5px;
    font-size: 0.66rem;
  }

  .typing-keyboard__shift {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .typing-keyboard__key {
    transition: none;
  }
}
</style>
