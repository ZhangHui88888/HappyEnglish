<script setup lang="ts">
/**
 * The tasks of today's plan. Rendered only when there are tasks: the description of a task names
 * its word book or material, and those lists load in the background (`usePlanLabels`).
 */
import { computed } from 'vue';
import type { PlanTask } from 'src/models/practice-plan';
import type { PlanDayTask } from 'src/services/practice/plan/plan-occurrence';
import type { PlanRowState, PlanTaskItem } from '../plan/plan-view-types';
import { usePlanLabels } from '../plan/usePlanLabels';
import HubPlanTask from './HubPlanTask.vue';

const props = defineProps<{ tasks: Array<PlanDayTask & PlanRowState> }>();
const emit = defineEmits<{
  toggle: [task: PlanTask, completed: boolean];
  start: [task: PlanTask];
}>();

const { describe } = usePlanLabels();

const items = computed<PlanTaskItem[]>(() =>
  props.tasks.map((entry) => ({ ...entry, description: describe(entry.task) })),
);
</script>

<template>
  <ul class="hub-plan-list">
    <HubPlanTask
      v-for="item in items"
      :key="item.task.id"
      :item="item"
      @toggle="emit('toggle', item.task, $event)"
      @start="emit('start', item.task)"
    />
  </ul>
</template>

<style scoped>
.hub-plan-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
