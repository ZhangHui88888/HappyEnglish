<script setup lang="ts">
/**
 * Progress of a running AI request: a bar (moving while the share is unknown), what is being
 * done, what the model is doing and for how long, and a cancel button.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { AiActivity } from './ai-activity';

const props = defineProps<{
  activity: AiActivity;
  label: string;
  /** Share done, 0–100; omitted while it cannot be known. */
  percent?: number | undefined;
}>();

const emit = defineEmits<{ cancel: [] }>();

const { t } = useI18n();

const known = computed(() => props.percent !== undefined);
const fillStyle = computed(() => ({ width: `${String(props.percent ?? 0)}%` }));
const phaseText = computed(() =>
  props.activity.phase.value === 'receiving'
    ? t('practice.stories.activity.receiving', {
        count: props.activity.receivedCharacters.value,
      })
    : t('practice.stories.activity.waiting'),
);
const elapsedText = computed(() =>
  t('practice.common.units.seconds', { count: props.activity.elapsedSeconds.value }),
);
</script>

<template>
  <div class="ai-task-progress">
    <div
      class="ai-task-progress__track"
      :class="{ 'ai-task-progress__track--unknown': !known }"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="percent"
      :aria-label="label"
    >
      <span class="ai-task-progress__fill" :style="known ? fillStyle : undefined" />
    </div>
    <div class="ai-task-progress__row">
      <p class="ai-task-progress__copy">
        <span class="ai-task-progress__label" role="status">{{ label }}</span>
        <span class="ai-task-progress__detail">{{ phaseText }} · {{ elapsedText }}</span>
      </p>
      <Button
        icon="pi pi-times"
        severity="secondary"
        outlined
        size="small"
        :label="t('practice.common.actions.cancel')"
        @click="emit('cancel')"
      />
    </div>
  </div>
</template>

<style scoped>
.ai-task-progress {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.ai-task-progress__track {
  position: relative;
  height: 0.3rem;
  border-radius: 1rem;
  background: var(--white-opacity-10);
  overflow: hidden;
}

.ai-task-progress__fill {
  display: block;
  height: 100%;
  background: var(--ui-accent);
  transition: width 0.3s ease-out;
}

.ai-task-progress__track--unknown .ai-task-progress__fill {
  width: 35%;
  animation: ai-task-progress-slide 1.4s ease-in-out infinite;
}

@keyframes ai-task-progress-slide {
  from {
    transform: translateX(-100%);
  }

  to {
    transform: translateX(290%);
  }
}

.ai-task-progress__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.ai-task-progress__copy {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
  margin: 0;
}

.ai-task-progress__label {
  color: rgb(var(--ui-ink));
  font-size: 0.9rem;
  font-weight: 600;
}

.ai-task-progress__detail {
  color: var(--ui-muted);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

@media (prefers-reduced-motion: reduce) {
  .ai-task-progress__fill {
    transition: none;
  }

  .ai-task-progress__track--unknown .ai-task-progress__fill {
    width: 100%;
    animation: none;
    opacity: 0.45;
  }
}
</style>
