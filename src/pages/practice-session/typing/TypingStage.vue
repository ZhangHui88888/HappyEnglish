<script setup lang="ts">
/**
 * Typing surface of both modes: the board's visual (default slot), the hidden capture input
 * and the pause layer. Focus loss, an active IME and Escape become pause reasons of the run;
 * typed input is passed on only while nothing pauses the run.
 */
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import TypingCaptureInput from './TypingCaptureInput.vue';
import TypingOverlay from './TypingOverlay.vue';
import type { TypingRun } from './typing-run';

const props = defineProps<{ run: TypingRun; autofocus: boolean }>();
const emit = defineEmits<{ type: [characters: string]; erase: [count: number]; eraseWord: [] }>();

const { t } = useI18n();
const capture = useTemplateRef('capture');

const pauses = computed(() => props.run.pauses.value);
const overlay = computed(() => {
  if (pauses.value.includes('start')) return 'start';
  if (pauses.value.includes('user')) return 'paused';
  return pauses.value.includes('focus') ? 'focus' : null;
});
const imeActive = computed(() => pauses.value.includes('ime'));

/** Read at the moment of the event: an IME that just ended must not swallow the next key. */
const accepting = (): boolean =>
  props.run.pauses.value.length === 0 && props.run.result.value === null;

function focusInput(): void {
  capture.value?.focus();
}

function resume(): void {
  props.run.setPause('start', false);
  props.run.setPause('user', false);
  focusInput();
}

function onPauseKey(): void {
  props.run.togglePause();
  if (!props.run.pauses.value.includes('user')) focusInput();
}

/** Every input counts as activity; it changes the text only while the run is going. */
function forward(send: () => void): void {
  props.run.markActive();
  if (accepting()) send();
}
</script>

<template>
  <div class="typing-stage">
    <div class="typing-stage__surface" @click="focusInput">
      <slot />
      <TypingCaptureInput
        ref="capture"
        :autofocus="autofocus"
        @type="(characters) => forward(() => emit('type', characters))"
        @erase="(count) => forward(() => emit('erase', count))"
        @erase-word="forward(() => emit('eraseWord'))"
        @ime="(active) => run.setPause('ime', active)"
        @focus-change="(focused) => run.setPause('focus', !focused)"
        @pause="onPauseKey"
      />
      <TypingOverlay v-if="overlay" :variant="overlay" @continue="resume" @finish="run.finish()" />
    </div>
    <p v-if="imeActive" class="typing-stage__ime" role="status">
      <i class="pi pi-language" aria-hidden="true" />
      <span>{{ t('practice.typing.session.imeHint') }}</span>
    </p>
  </div>
</template>

<style scoped>
.typing-stage {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  min-width: 0;
}

/* Tall enough for the pause and start cards even over a one-line text. */
.typing-stage__surface {
  position: relative;
  min-height: 11rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
  cursor: text;
}

/* The capture input itself is invisible: the surface shows where the typing goes. */
.typing-stage__surface:focus-within {
  border-color: var(--ui-accent);
  outline: 2px solid rgb(var(--ui-accent-rgb) / 15%);
  outline-offset: 2px;
}

.typing-stage__ime {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  margin: 0;
  padding: 0.6rem 0.8rem;
  border-radius: 10px;
  background: var(--color-warning-opacity-12);
  color: var(--color-warning-200);
  font-size: 0.85rem;
  line-height: 1.5;
}
</style>
