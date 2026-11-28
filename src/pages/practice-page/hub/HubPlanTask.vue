<script setup lang="ts">
/** One task of today's plan on the hub: tick it off, or start what it links to. */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import { practiceErrorKey } from 'src/services/practice-error';
import { PLAN_TASK_ICONS, type PlanTaskItem } from '../plan/plan-view-types';

const props = defineProps<{ item: PlanTaskItem }>();
const emit = defineEmits<{ toggle: [completed: boolean]; start: [] }>();

const { t } = useI18n();
const checkboxId = useId();

const task = computed(() => props.item.task);
/** Custom tasks link to nothing. */
const startable = computed(() => task.value.taskType !== 'custom');
const errorText = computed(() =>
  props.item.error === undefined ? '' : t(practiceErrorKey(props.item.error)),
);
</script>

<template>
  <li class="hub-task" :class="{ 'hub-task--done': item.completed }">
    <Checkbox
      :input-id="checkboxId"
      :model-value="item.completed"
      binary
      :disabled="item.busy"
      @update:model-value="emit('toggle', $event)"
    />
    <div class="hub-task__body">
      <label :for="checkboxId" class="hub-task__name">
        <i :class="PLAN_TASK_ICONS[task.taskType]" aria-hidden="true" />
        <span class="hub-task__title">{{ task.title }}</span>
      </label>
      <span v-if="item.description" class="hub-task__detail">{{ item.description }}</span>
      <span v-if="item.hinted" class="hub-task__hint">
        <i class="pi pi-check-circle" aria-hidden="true" />
        {{ t('practice.hub.plan.doneHint') }}
      </span>
      <span v-if="errorText" class="hub-task__error" role="alert">{{ errorText }}</span>
    </div>
    <Button
      v-if="startable"
      size="small"
      text
      icon="pi pi-play"
      :label="t('practice.common.actions.start')"
      :loading="item.busy"
      @click="emit('start')"
    />
  </li>
</template>

<style scoped>
.hub-task {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
  padding: 0.6rem 0.2rem;
}

.hub-task + .hub-task {
  border-top: 1px solid var(--white-opacity-6);
}

.hub-task__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

.hub-task__name {
  display: flex;
  align-items: baseline;
  gap: 0.45rem;
  font-size: 0.9rem;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.hub-task__name .pi {
  color: var(--ui-accent);
  font-size: 0.85rem;
}

.hub-task--done .hub-task__title {
  color: var(--ui-muted);
  text-decoration: line-through;
}

.hub-task__detail,
.hub-task__hint,
.hub-task__error {
  font-size: 0.78rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.hub-task__detail {
  color: var(--ui-muted);
}

.hub-task__hint {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: var(--color-success);
}

.hub-task__error {
  color: var(--color-danger);
}
</style>
