<script setup lang="ts">
/**
 * "Today's plan": the study-plan tasks of today with their check-ins (optimistic, taken back
 * when the request fails) and the start rules of the plan view (`usePlanTaskActions`). Without
 * tasks the card invites the learner to plan.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { PlanTask } from 'src/models/practice-plan';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { dayTasks } from 'src/services/practice/plan/plan-occurrence';
import { toLocalDate } from 'src/utils/practice-dates';
import type { PlanRowState } from '../plan/plan-view-types';
import { usePlanTaskActions } from '../plan/usePlanTaskActions';
import HubCard from './HubCard.vue';
import HubEmptyAction from './HubEmptyAction.vue';
import HubPlanList from './HubPlanList.vue';

const IDLE: PlanRowState = { busy: false, error: undefined };

const { t } = useI18n();
const { openView } = usePracticeNavigation();
const today = ref(toLocalDate());
const { data, loading, error, reload } = useAsyncResource(() =>
  PracticePlanApi.getPlanRange(today.value, today.value),
);

/**
 * A hub left open past midnight must neither show nor tick yesterday's plan: the date is read
 * again when the window comes back and before every tick, and a new day loads the card again.
 * Returns whether the day changed.
 */
function followToday(): boolean {
  const now = toLocalDate();
  if (now === today.value) return false;
  today.value = now;
  void reload();
  return true;
}

const onVisibilityChange = (): void => {
  if (document.visibilityState === 'visible') followToday();
};
onMounted(() => {
  window.addEventListener('focus', followToday);
  document.addEventListener('visibilitychange', onVisibilityChange);
});
onBeforeUnmount(() => {
  window.removeEventListener('focus', followToday);
  document.removeEventListener('visibilitychange', onVisibilityChange);
});

/** The loaded plan covers today only, so a check-in is found by its task id. */
function setCheckIn(taskId: number, date: string, completed: boolean): void {
  const plan = data.value;
  if (!plan) return;
  const kept = plan.completions.filter((completion) => completion.taskId !== taskId);
  plan.completions = completed ? [...kept, { taskId, date }] : kept;
}

// The hub neither deletes tasks nor touches templates; only check-ins and starts happen here.
const actions = usePlanTaskActions({
  onTasksChanged: () => void reload(),
  onTemplatesChanged: () => undefined,
  onCompletion: setCheckIn,
});

const tasks = computed(() => {
  const plan = data.value;
  if (!plan) return [];
  return dayTasks(plan, today.value).map((entry) => ({
    ...entry,
    ...(actions.states.value[entry.task.id] ?? IDLE),
  }));
});
const progress = computed(() =>
  t('practice.hub.plan.progress', {
    done: tasks.value.filter((entry) => entry.completed).length,
    total: tasks.value.length,
  }),
);

/** A tick on a card that still shows yesterday is dropped: the card loads today's plan instead. */
function toggle(task: PlanTask, completed: boolean): void {
  if (followToday()) return;
  actions.toggle(task, today.value, completed);
}
</script>

<template>
  <HubCard :title="t('practice.hub.plan.title')" icon="pi pi-calendar">
    <template v-if="tasks.length > 0" #aside>
      <span class="hub-plan__progress">{{ progress }}</span>
      <Button
        size="small"
        text
        icon="pi pi-angle-right"
        icon-pos="right"
        :label="t('practice.hub.plan.open')"
        @click="openView('plan')"
      />
    </template>
    <PracticeAsyncState :loading="loading" :error="error" @retry="reload">
      <HubPlanList v-if="tasks.length > 0" :tasks="tasks" @toggle="toggle" @start="actions.start" />
      <HubEmptyAction
        v-else
        icon="pi pi-calendar-plus"
        :text="t('practice.hub.plan.empty')"
        :action-label="t('practice.hub.plan.create')"
        @action="openView('plan')"
      />
    </PracticeAsyncState>
  </HubCard>
</template>

<style scoped>
.hub-plan__progress {
  color: var(--ui-muted);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}
</style>
