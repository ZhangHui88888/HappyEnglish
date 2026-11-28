<script setup lang="ts">
/**
 * What the item asks for (its hint), the play button and the audio problems of SPEC 6.10:
 * a refused autoplay needs a tap; a failed load offers retry and, while answering, skip.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { DrillHint } from 'src/services/practice/drills/drill-types';
import type { DrillAudioState } from './drill-audio';

const props = defineProps<{
  hint?: DrillHint | undefined;
  audio: DrillAudioState;
  /** `practice.apiErrors` code of a failed load; '' when unknown. */
  errorCode: string;
  canSkip: boolean;
}>();

const emit = defineEmits<{ play: []; skip: [] }>();

const { t } = useI18n();

const hintLabel = computed(() => (props.hint ? t(`practice.drills.hints.${props.hint}`) : ''));
const errorDetail = computed(() =>
  props.errorCode ? t(`practice.apiErrors.${props.errorCode}`) : '',
);
</script>

<template>
  <div class="drill-prompt">
    <span v-if="hintLabel" class="drill-prompt__hint">{{ hintLabel }}</span>
    <Button
      class="drill-prompt__play"
      :class="{ 'drill-prompt__play--playing': audio === 'playing' }"
      icon="pi pi-volume-up"
      rounded
      :aria-label="t('practice.common.audio.play')"
      @click="emit('play')"
    />
    <Button
      v-if="audio === 'blocked'"
      class="drill-prompt__unlock"
      icon="pi pi-volume-off"
      :label="t('practice.common.audio.blocked')"
      @click="emit('play')"
    />
    <div v-else-if="audio === 'error'" class="drill-prompt__error" role="alert">
      <p class="drill-prompt__error-text">{{ t('practice.common.audio.error') }}</p>
      <p v-if="errorDetail" class="drill-prompt__error-detail">{{ errorDetail }}</p>
      <div class="drill-prompt__error-actions">
        <Button
          size="small"
          icon="pi pi-refresh"
          :label="t('practice.common.actions.retry')"
          @click="emit('play')"
        />
        <Button
          v-if="canSkip"
          size="small"
          severity="secondary"
          text
          :label="t('practice.common.actions.skip')"
          @click="emit('skip')"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.drill-prompt {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
}

.drill-prompt__hint {
  padding: 0.2rem 0.75rem;
  border-radius: 999px;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.drill-prompt__play.p-button {
  width: 4.25rem;
  height: 4.25rem;
  font-size: 1.4rem;
}

.drill-prompt__play--playing.p-button {
  box-shadow: 0 0 0 6px rgb(var(--ui-accent-rgb) / 15%);
}

.drill-prompt__error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.75rem 0.9rem;
  border-radius: 12px;
  background: var(--color-danger-opacity-15);
  text-align: center;
}

.drill-prompt__error-text {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1.5;
}

.drill-prompt__error-detail {
  margin: 0;
  color: rgb(var(--ui-ink) / 80%);
  font-size: 0.82rem;
  line-height: 1.5;
}

.drill-prompt__error-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}
</style>
