<script setup lang="ts">
/**
 * The hidden input every typing board reads from. Characters come from `input` events (the
 * event's text for plain keys, otherwise the value compared with the previous one, see
 * `input-diff.ts`), never from keydown; paste, drop and undo are blocked in `beforeinput`,
 * Ctrl+Backspace becomes `eraseWord`. A keydown with `key === 'Process'` (or a
 * composition producing non-English text) means an input method (IME) is composing: its text
 * is dropped and `ime` reports it until plain typing arrives again. Mobile keyboards that
 * compose English words are read live. Escape (`typing.pause`) is the only shortcut.
 */
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePracticeShortcuts } from 'src/composables/practice/sessions/usePracticeShortcuts';
import { CAPTURE_SENTINEL, diffInput } from 'src/services/practice/typing/input-diff';
import { normalizeTypedInput } from 'src/services/practice/typing/typing-text';

const props = defineProps<{ autofocus: boolean }>();

const emit = defineEmits<{
  type: [characters: string];
  erase: [count: number];
  eraseWord: [];
  ime: [active: boolean];
  focusChange: [focused: boolean];
  pause: [];
}>();

const { t } = useI18n();
const input = ref<HTMLInputElement | null>(null);

/** Input types that would put text into the field without typing it, or edit earlier text. */
const BLOCKED_INPUT = new Set([
  'insertFromPaste',
  'insertFromPasteAsQuotation',
  'insertFromDrop',
  'insertFromYank',
  'insertReplacementText',
  'insertLineBreak',
  'insertParagraph',
  'historyUndo',
  'historyRedo',
  'deleteContentForward',
  'deleteWordForward',
  'deleteByCut',
]);
const WORD_ERASE = new Set([
  'deleteWordBackward',
  'deleteSoftLineBackward',
  'deleteHardLineBackward',
]);
const NON_ENGLISH = /[^\x20-\x7E]/;

/** The value after the last processed change. */
let mirror = CAPTURE_SENTINEL;
let composing = false;
let imeActive = false;

function reset(): void {
  mirror = CAPTURE_SENTINEL;
  const element = input.value;
  if (!element) return;
  element.value = CAPTURE_SENTINEL;
  element.setSelectionRange(CAPTURE_SENTINEL.length, CAPTURE_SENTINEL.length);
}

function setIme(active: boolean): void {
  if (imeActive === active) return;
  imeActive = active;
  emit('ime', active);
}

function onBeforeInput(event: Event): void {
  const { inputType } = event as InputEvent;
  if (WORD_ERASE.has(inputType)) {
    event.preventDefault();
    emit('eraseWord');
  } else if (BLOCKED_INPUT.has(inputType)) {
    event.preventDefault();
  }
}

function emitTyped(text: string): void {
  const typed = normalizeTypedInput(text);
  if (typed !== '') emit('type', typed);
}

/** Reports what changed since the last event; a word being composed stays until it is committed. */
function readChange(element: HTMLInputElement): void {
  const change = diffInput(mirror, element.value);
  mirror = element.value;
  if (change.removed > 0) emit('erase', change.removed);
  emitTyped(change.added);
  if (!composing) reset();
}

/**
 * A plain key reports its text (or the Backspace) itself, whatever the caret or a selection
 * did to the value; everything else, compositions above all, is read from the value.
 */
function readEvent(element: HTMLInputElement, event: InputEvent): void {
  if (composing) {
    readChange(element);
  } else if (event.inputType === 'insertText' && event.data) {
    emitTyped(event.data);
    reset();
  } else if (event.inputType === 'deleteContentBackward') {
    emit('erase', 1);
    reset();
  } else {
    readChange(element);
  }
}

/** Plain typing outside a composition: the learner switched back to English input. */
const isPlainTyping = (event: InputEvent): boolean =>
  !composing && event.inputType === 'insertText';

function onInput(event: Event): void {
  const element = input.value;
  if (!element) return;
  const inputEvent = event as InputEvent;
  if (composing && NON_ENGLISH.test(element.value)) setIme(true);
  if (imeActive && !isPlainTyping(inputEvent)) {
    if (!composing) reset();
    return;
  }
  setIme(false);
  readEvent(element, inputEvent);
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Process') setIme(true);
}

function onCompositionStart(): void {
  composing = true;
}

function onCompositionEnd(): void {
  composing = false;
  const element = input.value;
  if (imeActive || !element) reset();
  else readChange(element);
}

usePracticeShortcuts('typing', { 'typing.pause': () => emit('pause') }, { answerInput: input });

onMounted(() => {
  reset();
  if (props.autofocus) input.value?.focus();
  emit('focusChange', document.activeElement === input.value);
});

defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
  <input
    ref="input"
    class="typing-capture"
    type="text"
    lang="en"
    autocomplete="off"
    autocapitalize="off"
    autocorrect="off"
    spellcheck="false"
    :aria-label="t('practice.typing.session.inputLabel')"
    @beforeinput="onBeforeInput"
    @input="onInput"
    @keydown="onKeydown"
    @compositionstart="onCompositionStart"
    @compositionend="onCompositionEnd"
    @focus="emit('focusChange', true)"
    @blur="emit('focusChange', false)"
  />
</template>

<style scoped>
/* Invisible but focusable and inside the viewport, so mobile browsers open their keyboard;
   16px keeps iOS from zooming in on focus. */
.typing-capture {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 1px;
  height: 1px;
  padding: 0;
  border: 0;
  font-size: 16px;
  opacity: 0;
  pointer-events: none;
}
</style>
