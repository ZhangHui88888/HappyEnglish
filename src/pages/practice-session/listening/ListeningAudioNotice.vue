<script setup lang="ts">
/**
 * Audio problems of SPEC 6.10: a refused autoplay covers the stage with "tap to enable sound"
 * (the tap plays again); a failed load shows the reason with Retry and Skip.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { ListeningAudioIssue } from './listening-audio';

const props = defineProps<{
  issue: ListeningAudioIssue | null;
  /** `practice.apiErrors` code of the failure. */
  errorCode: string;
}>();

const emit = defineEmits<{ retry: []; skip: [] }>();

const { t } = useI18n();
const reason = computed(() => t(`practice.apiErrors.${props.errorCode || 'unknown'}`));
</script>

<template>
  <button
    v-if="issue === 'blocked'"
    type="button"
    class="listening-audio-notice__overlay"
    @click="emit('retry')"
  >
    <span class="listening-audio-notice__prompt">
      <i class="pi pi-volume-up" aria-hidden="true" />
      <span>{{ t('practice.common.audio.blocked') }}</span>
    </span>
  </button>
  <div v-else-if="issue === 'error'" class="listening-audio-notice__error" role="alert">
    <p class="listening-audio-notice__text">
      <strong>{{ t('practice.common.audio.error') }}</strong>
      <span>{{ reason }}</span>
    </p>
    <div class="listening-audio-notice__actions">
      <Button
        size="small"
        icon="pi pi-refresh"
        :label="t('practice.common.actions.retry')"
        @click="emit('retry')"
      />
      <Button
        size="small"
        severity="secondary"
        text
        icon="pi pi-forward"
        :label="t('practice.common.actions.skip')"
        @click="emit('skip')"
      />
    </div>
  </div>
</template>

<style scoped>
.listening-audio-notice__overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: block;
  padding: 3rem 1rem;
  border: 0;
  border-radius: 14px;
  background: var(--ui-bg);
  background: color-mix(in srgb, var(--ui-bg) 88%, transparent);
  color: rgb(var(--ui-ink));
  font: inherit;
  font-size: 1.05rem;
  font-weight: 600;
  cursor: pointer;
}

/* Sticky, so the prompt stays in view over a long playback list. */
.listening-audio-notice__prompt {
  position: sticky;
  top: 6rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.listening-audio-notice__prompt .pi {
  font-size: 2rem;
  color: var(--ui-accent);
}

.listening-audio-notice__error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.65rem 0.85rem;
  border: 1px solid var(--color-danger);
  border-radius: 10px;
  background: var(--color-danger-opacity-15);
}

.listening-audio-notice__text {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.45;
}

.listening-audio-notice__actions {
  display: flex;
  gap: 0.35rem;
}
</style>
