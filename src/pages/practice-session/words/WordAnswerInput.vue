<script setup lang="ts">
/**
 * The answer input of the typed steps (SPEC 6.9 input contract): a plain text input without a
 * name or a form, autocomplete, autocorrect or spellcheck. An input-method composition is
 * reported so that nothing is submitted meanwhile. It takes the focus when a step appears.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { injectAnswerInput } from './useWordSessionActions';

const props = defineProps<{
  value: string;
  placeholder: string;
  readonly: boolean;
  tone: 'idle' | 'correct' | 'wrong';
  /** Changes whenever the input starts empty again (a new step, a new try): it takes the focus. */
  focusKey: string;
}>();
const emit = defineEmits<{ input: [value: string]; compose: [composing: boolean] }>();

const element = ref<HTMLInputElement | null>(null);
const registered = injectAnswerInput();

function focus(): void {
  void nextTick(() => element.value?.focus({ preventScroll: true }));
}

function onInput(event: Event): void {
  emit('input', (event.target as HTMLInputElement).value);
}

onMounted(() => {
  registered.value = element.value;
  focus();
});
onBeforeUnmount(() => {
  if (registered.value === element.value) registered.value = null;
});
// The text was cleared by the session: the element may still show what was typed last.
watch(
  () => props.focusKey,
  () => {
    if (element.value) element.value.value = props.value;
    focus();
  },
);
</script>

<template>
  <input
    ref="element"
    class="word-answer-input"
    :class="`word-answer-input--${tone}`"
    type="text"
    lang="en"
    autocomplete="off"
    autocapitalize="off"
    autocorrect="off"
    spellcheck="false"
    :value="value"
    :placeholder="placeholder"
    :aria-label="placeholder"
    :readonly="readonly"
    @input="onInput"
    @compositionstart="emit('compose', true)"
    @compositionend="emit('compose', false)"
  />
</template>

<style scoped>
.word-answer-input {
  width: min(100%, 28rem);
  padding: 0.35rem 0.5rem 0.5rem;
  border: 0;
  border-bottom: 2px solid var(--ui-border);
  border-radius: 0;
  background: transparent;
  color: rgb(var(--ui-ink));
  font-size: calc(2rem * var(--word-scale, 1));
  font-weight: 600;
  letter-spacing: 0.04em;
  text-align: center;
  transition: border-color 160ms ease;
}

.word-answer-input::placeholder {
  color: var(--ui-muted);
  font-size: calc(1.35rem * var(--word-scale, 1));
  font-weight: 400;
  letter-spacing: normal;
}

.word-answer-input:focus {
  border-bottom-color: var(--ui-accent);
  outline: none;
}

.word-answer-input:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: 4px;
}

.word-answer-input--correct {
  border-bottom-color: var(--color-success);
  color: var(--color-success);
}

.word-answer-input--wrong {
  border-bottom-color: var(--color-danger);
  color: var(--color-danger);
}

@media (prefers-reduced-motion: reduce) {
  .word-answer-input {
    transition: none;
  }
}
</style>
