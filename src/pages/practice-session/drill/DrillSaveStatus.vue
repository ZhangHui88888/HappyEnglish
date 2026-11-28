<script setup lang="ts">
/** Whether the finished run reached the history; a failed save can be retried. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { practiceErrorKey } from 'src/services/practice-error';
import type { DrillSaveState } from './drill-save';

const props = defineProps<{ state: DrillSaveState; error: unknown }>();

const emit = defineEmits<{ retry: [] }>();

const ICONS: Readonly<Record<DrillSaveState, string>> = {
  saving: 'pi-spin pi-spinner',
  saved: 'pi-check-circle',
  failed: 'pi-exclamation-triangle',
};

const { t } = useI18n();

const message = computed(() => {
  if (props.state === 'saving') return t('practice.drills.session.saving');
  if (props.state === 'saved') return t('practice.drills.session.saved');
  return t(practiceErrorKey(props.error));
});
</script>

<template>
  <div
    class="drill-save-status"
    :class="`drill-save-status--${state}`"
    :role="state === 'failed' ? 'alert' : 'status'"
  >
    <i class="pi" :class="ICONS[state]" aria-hidden="true" />
    <span class="drill-save-status__text">{{ message }}</span>
    <Button
      v-if="state === 'failed'"
      size="small"
      text
      icon="pi pi-refresh"
      :label="t('practice.common.actions.retry')"
      @click="emit('retry')"
    />
  </div>
</template>

<style scoped>
.drill-save-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  color: var(--ui-muted);
  font-size: 0.85rem;
}

.drill-save-status--saved {
  color: var(--color-success);
}

.drill-save-status--failed {
  color: var(--color-danger);
}

.drill-save-status__text {
  min-width: 0;
}

@media (prefers-reduced-motion: reduce) {
  .drill-save-status .pi-spin {
    animation: none;
  }
}
</style>
