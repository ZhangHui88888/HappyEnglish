<script setup lang="ts">
/**
 * What the walkman says when it is not simply playing: sound refused (tap to enable), audio
 * failed (with the reason and a retry), paused, or the whole list heard.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { PRACTICE_ERROR_CODES } from 'src/services/practice-error';
import type { WalkmanStatus } from './walkman-playback';

const props = defineProps<{ status: WalkmanStatus; errorCode: string; total: number }>();
const emit = defineEmits<{ resume: []; restart: []; exit: [] }>();

const { t } = useI18n();

const reason = computed(() =>
  PRACTICE_ERROR_CODES.includes(props.errorCode) ? t(`practice.apiErrors.${props.errorCode}`) : '',
);
</script>

<template>
  <div v-if="status === 'blocked'" class="walkman-notice" role="status">
    <Button
      class="walkman-notice__unlock"
      icon="pi pi-volume-up"
      :label="t('practice.common.audio.blocked')"
      @click="emit('resume')"
    />
  </div>
  <div v-else-if="status === 'error'" class="walkman-notice walkman-notice--error" role="alert">
    <p class="walkman-notice__text">{{ t('practice.common.audio.error') }}</p>
    <p v-if="reason" class="walkman-notice__reason">{{ reason }}</p>
    <Button
      class="walkman-notice__retry"
      icon="pi pi-refresh"
      size="small"
      :label="t('practice.common.actions.retry')"
      @click="emit('resume')"
    />
  </div>
  <div v-else-if="status === 'finished'" class="walkman-notice" role="status">
    <p class="walkman-notice__text">
      {{ t('practice.settings.walkman.finished', { count: total }) }}
    </p>
    <div class="walkman-notice__actions">
      <Button
        class="walkman-notice__again"
        icon="pi pi-replay"
        :label="t('practice.settings.walkman.again')"
        @click="emit('restart')"
      />
      <Button
        class="walkman-notice__back"
        severity="secondary"
        outlined
        :label="t('practice.common.actions.back')"
        @click="emit('exit')"
      />
    </div>
  </div>
  <p v-else-if="status === 'paused'" class="walkman-notice__paused" role="status">
    {{ t('practice.settings.walkman.paused') }}
  </p>
</template>

<style scoped>
.walkman-notice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  max-width: 32rem;
  padding: 0.9rem 1.1rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--ui-card);
  text-align: center;
}

.walkman-notice--error {
  border-color: var(--color-danger);
  background: var(--color-danger-opacity-15);
}

.walkman-notice__text,
.walkman-notice__reason {
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 0.92rem;
  line-height: 1.5;
}

.walkman-notice__reason {
  color: var(--ui-muted);
  font-size: 0.85rem;
}

.walkman-notice__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}

.walkman-notice__paused {
  margin: 0;
  padding: 0.2rem 0.75rem;
  border-radius: 999px;
  background: var(--white-opacity-8);
  color: var(--ui-muted);
  font-size: 0.8rem;
}
</style>
