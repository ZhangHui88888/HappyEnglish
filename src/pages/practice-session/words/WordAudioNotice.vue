<script setup lang="ts">
/**
 * Audio trouble of the session (SPEC 6.10): a refused autoplay covers the step with a "tap to
 * enable sound" button (the tap replays); a failed load shows why, with Retry and, while the
 * word is unanswered, Skip (no attempt is recorded).
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { WordAudioStatus } from './word-session-audio';

const props = defineProps<{ status: WordAudioStatus; errorCode: string; canSkip: boolean }>();
const emit = defineEmits<{ retry: []; skip: [] }>();

const { t } = useI18n();

const reason = computed(() => (props.errorCode ? t(`practice.apiErrors.${props.errorCode}`) : ''));
</script>

<template>
  <button
    v-if="status === 'blocked'"
    type="button"
    class="word-audio-notice word-audio-notice--blocked"
    @click="emit('retry')"
  >
    <i class="pi pi-volume-up" aria-hidden="true" />
    <span>{{ t('practice.common.audio.blocked') }}</span>
  </button>
  <div
    v-else-if="status === 'error'"
    class="word-audio-notice word-audio-notice--error"
    role="alert"
  >
    <p class="word-audio-notice__text">
      {{ t('practice.common.audio.error') }}
      <span v-if="reason">{{ reason }}</span>
    </p>
    <div class="word-audio-notice__actions">
      <Button
        size="small"
        icon="pi pi-refresh"
        :label="t('practice.common.actions.retry')"
        @click="emit('retry')"
      />
      <Button
        v-if="canSkip"
        size="small"
        severity="secondary"
        outlined
        icon="pi pi-step-forward"
        :label="t('practice.session.actions.skipWord')"
        @click="emit('skip')"
      />
    </div>
  </div>
</template>

<style scoped>
.word-audio-notice--blocked {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  border: 0;
  border-radius: 1rem;
  background: rgb(var(--ui-accent-rgb) / 15%);
  backdrop-filter: blur(6px);
  color: rgb(var(--ui-ink));
  font: inherit;
  font-size: 1.05rem;
  font-weight: 600;
  cursor: pointer;
}

.word-audio-notice--blocked .pi {
  font-size: 2rem;
  color: var(--ui-accent);
}

.word-audio-notice--error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  width: min(100%, 32rem);
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-danger);
  border-radius: 0.75rem;
  background: var(--color-danger-opacity-15);
}

.word-audio-notice__text {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.9rem;
}

.word-audio-notice__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}
</style>
