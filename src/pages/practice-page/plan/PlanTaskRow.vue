<script setup lang="ts">
/** One task of the selected day: check-in, what it links to, start, and a menu of the rest. */
import { computed, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Menu from 'primevue/menu';
import type { MenuItem } from 'primevue/menuitem';
import { practiceErrorKey } from 'src/services/practice-error';
import { formatLocalDate } from 'src/services/practice/plan/plan-format';
import { PLAN_TASK_ICONS, type PlanRowAction, type PlanTaskItem } from './plan-view-types';

const props = defineProps<{ item: PlanTaskItem }>();
const emit = defineEmits<{ toggle: [completed: boolean]; action: [action: PlanRowAction] }>();

const { t, locale } = useI18n();
const id = useId();
const checkboxId = `${id}-done`;
const menuId = `${id}-menu`;
const menu = ref<InstanceType<typeof Menu> | null>(null);

const task = computed(() => props.item.task);
const repeatText = computed(() => {
  const { repeatRule, endDate } = task.value;
  if (repeatRule === 'once') return '';
  if (endDate === undefined) return t('practice.plan.repeat.daily');
  const date = formatLocalDate(endDate, locale.value, { dateStyle: 'medium' });
  return t('practice.plan.repeat.dailyUntil', { date });
});
const badges = computed(() =>
  [repeatText.value, task.value.planId ? t('practice.plan.task.generated') : ''].filter(
    (badge) => badge !== '',
  ),
);
const errorText = computed(() =>
  props.item.error === undefined ? '' : t(practiceErrorKey(props.item.error)),
);
/** Custom tasks have nothing to open. */
const startable = computed(() => task.value.taskType !== 'custom');

const menuItems = computed<MenuItem[]>(() => {
  const entry = (action: PlanRowAction, icon: string, label: string): MenuItem => ({
    label,
    icon,
    command: () => emit('action', action),
  });
  return [
    entry('edit', 'pi pi-pencil', t('practice.common.actions.edit')),
    entry('saveTemplate', 'pi pi-bookmark', t('practice.plan.actions.saveAsTemplate')),
    { separator: true },
    entry('remove', 'pi pi-trash', t('practice.common.actions.delete')),
    ...(task.value.planId === undefined
      ? []
      : [entry('removePlan', 'pi pi-calendar-times', t('practice.plan.actions.deletePlan'))]),
  ];
});

const toggleMenu = (event: Event): void => menu.value?.toggle(event);
</script>

<template>
  <li class="plan-task" :class="{ 'is-done': item.completed }">
    <Checkbox
      :input-id="checkboxId"
      :model-value="item.completed"
      binary
      :disabled="item.busy"
      class="plan-task__check"
      @update:model-value="emit('toggle', $event)"
    />
    <div class="plan-task__body">
      <label :for="checkboxId" class="plan-task__title">
        <i :class="PLAN_TASK_ICONS[task.taskType]" aria-hidden="true" />
        <span>{{ task.title }}</span>
      </label>
      <p class="plan-task__meta">{{ item.description }}</p>
      <p v-if="task.note" class="plan-task__note">{{ task.note }}</p>
      <p v-if="item.hinted" class="plan-task__hint">
        <i class="pi pi-check-circle" aria-hidden="true" />{{ t('practice.plan.task.doneHint') }}
      </p>
      <div v-if="badges.length > 0" class="plan-task__badges">
        <span v-for="badge in badges" :key="badge" class="plan-task__badge">{{ badge }}</span>
      </div>
      <p v-if="errorText" class="plan-task__error" role="alert">{{ errorText }}</p>
    </div>
    <div class="plan-task__actions">
      <Button
        v-if="startable"
        :label="t('practice.common.actions.start')"
        icon="pi pi-play"
        size="small"
        :loading="item.busy"
        @click="emit('action', 'start')"
      />
      <Button
        icon="pi pi-ellipsis-v"
        text
        rounded
        severity="secondary"
        size="small"
        :aria-label="t('practice.plan.actions.moreActions', { title: task.title })"
        aria-haspopup="true"
        :aria-controls="menuId"
        @click="toggleMenu"
      />
      <Menu :id="menuId" ref="menu" :model="menuItems" popup />
    </div>
  </li>
</template>

<style scoped>
/* On narrow screens the actions wrap below the text instead of squeezing it. */
.plan-task {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.5rem 0.75rem;
  padding: 0.8rem 0.9rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-card);
}

.plan-task__check {
  margin-top: 0.15rem;
}

.plan-task__body {
  display: flex;
  flex: 1 1 12rem;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 0;
}

.plan-task__title {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  color: rgb(var(--ui-ink));
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.plan-task__title .pi {
  color: var(--ui-accent);
}

.is-done .plan-task__title span {
  color: var(--ui-muted);
  text-decoration: line-through;
}

.plan-task__meta,
.plan-task__note,
.plan-task__hint,
.plan-task__error {
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.plan-task__meta,
.plan-task__note {
  color: var(--ui-muted);
}

.plan-task__note {
  white-space: pre-line;
}

.plan-task__hint {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  color: var(--color-success);
}

.plan-task__error {
  color: var(--color-danger);
}

.plan-task__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.plan-task__badge {
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
  font-size: 0.72rem;
}

.plan-task__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.25rem;
  margin-left: auto;
}
</style>
