<script setup lang="ts">
/**
 * Prompt of a listening question: only a play button, never the word. A refused autoplay
 * turns it into "tap to enable sound" (the tap plays the word); a failed play shows why, with
 * a retry. The replay shortcut (Tab by default) works while the prompt is shown.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeShortcuts } from 'src/composables/practice/sessions/usePracticeShortcuts';
import type { VocabTestAudioStatus } from './vocab-test-audio';

const props = defineProps<{
  status: VocabTestAudioStatus;
  /** `practice.apiErrors` code of a failed play, '' when unknown. */
  errorCode: string;
  /** The speech service reported that it is not running. */
  speechDown: boolean;
}>();
const emit = defineEmits<{ play: [] }>();

const { t } = useI18n();

const errorReason = computed(() =>
  props.errorCode === '' ? '' : t(`practice.apiErrors.${props.errorCode}`),
);

usePracticeShortcuts('word', { 'word.replay': () => emit('play') });
</script>

<template>
  <div class="vocab-test-listen">
    <p v-if="speechDown" class="vocab-test-listen__banner" role="status">
      {{ t('practice.apiErrors.tts_unavailable') }} {{ t('practice.test.session.ttsHint') }}
    </p>
    <p class="vocab-test-listen__instruction">{{ t('practice.test.session.listenPrompt') }}</p>
    <button
      v-if="status === 'blocked'"
      type="button"
      class="vocab-test-listen__unlock"
      @click="emit('play')"
    >
      <i class="pi pi-volume-off" aria-hidden="true" />
      <span>{{ t('practice.common.audio.blocked') }}</span>
    </button>
    <button
      v-else
      type="button"
      class="vocab-test-listen__play"
      :class="{ 'vocab-test-listen__play--playing': status === 'playing' }"
      :aria-label="t('practice.common.audio.play')"
      @click="emit('play')"
    >
      <i class="pi pi-volume-up" aria-hidden="true" />
    </button>
    <div v-if="status === 'error'" class="vocab-test-listen__error" role="alert">
      <span>{{ t('practice.common.audio.error') }} {{ errorReason }}</span>
      <Button
        size="small"
        icon="pi pi-refresh"
        :label="t('practice.common.actions.retry')"
        @click="emit('play')"
      />
    </div>
  </div>
</template>

<style scoped>
.vocab-test-listen {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.85rem;
  width: 100%;
}

.vocab-test-listen__banner {
  margin: 0;
  padding: 0.6rem 0.85rem;
  border-radius: 0.6rem;
  background: var(--color-warning-opacity-12);
  color: var(--color-warning-200);
  font-size: 0.85rem;
  line-height: 1.5;
  text-align: left;
}

.vocab-test-listen__instruction {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.95rem;
}

.vocab-test-listen__play {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 5rem;
  height: 5rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--ui-card);
  color: var(--ui-accent);
  font-size: 2rem;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    transform 140ms ease;
}

.vocab-test-listen__play:hover {
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.vocab-test-listen__play--playing {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
  animation: vocab-test-listen-pulse 1s ease-in-out infinite;
}

@keyframes vocab-test-listen-pulse {
  50% {
    transform: scale(1.06);
  }
}

.vocab-test-listen__unlock {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 5rem;
  padding: 1rem 1.5rem;
  border: 1px dashed var(--ui-accent);
  border-radius: 1rem;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: rgb(var(--ui-ink));
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.vocab-test-listen__error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.5rem 0.75rem;
  color: var(--color-danger);
  font-size: 0.85rem;
  line-height: 1.5;
}

@media (prefers-reduced-motion: reduce) {
  .vocab-test-listen__play {
    transition: none;
  }

  .vocab-test-listen__play--playing {
    animation: none;
  }
}
</style>
