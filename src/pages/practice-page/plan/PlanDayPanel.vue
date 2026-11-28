<script setup lang="ts">
/** The selected day: its tasks (loading, error and empty states included) and "add task". */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import type { PlanTask } from 'src/models/practice-plan';
import { formatLocalDate } from 'src/services/practice/plan/plan-format';
import PlanTaskRow from './PlanTaskRow.vue';
import type { PlanRowAction, PlanTaskItem } from './plan-view-types';

const props = defineProps<{
  date: string;
  today: string;
  items: PlanTaskItem[];
  loading: boolean;
  error?: unknown;
}>();
const emit = defineEmits<{
  retry: [];
  add: [];
  toggle: [task: PlanTask, completed: boolean];
  action: [action: PlanRowAction, task: PlanTask];
}>();

const { t, locale } = useI18n();
const headingId = useId();

const heading = computed(() =>
  formatLocalDate(props.date, locale.value, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }),
);
</script>

<template>
  <section class="plan-day" :aria-labelledby="headingId">
    <header class="plan-day__header">
      <div class="plan-day__heading">
        <h2 :id="headingId" class="plan-day__title">{{ heading }}</h2>
        <span v-if="date === today" class="plan-day__today">
          {{ t('practice.common.labels.today') }}
        </span>
      </div>
      <Button
        :label="t('practice.plan.actions.addTask')"
        icon="pi pi-plus"
        size="small"
        @click="emit('add')"
      />
    </header>
    <PracticeAsyncState
      :loading="loading"
      :error="error"
      :empty="items.length === 0"
      :empty-text="t('practice.plan.day.empty')"
      @retry="emit('retry')"
    >
      <ul class="plan-day__list">
        <PlanTaskRow
          v-for="item in items"
          :key="item.task.id"
          :item="item"
          @toggle="emit('toggle', item.task, $event)"
          @action="emit('action', $event, item.task)"
        />
      </ul>
    </PracticeAsyncState>
  </section>
</template>

<style scoped>
.plan-day {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  min-width: 0;
  padding: 1rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-panel);
}

.plan-day__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
}

.plan-day__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.6rem;
  min-width: 0;
}

.plan-day__title {
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 1rem;
  font-weight: 650;
  line-height: 1.4;
}

.plan-day__today {
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  background: var(--ui-button);
  color: var(--ui-button-text);
  font-size: 0.72rem;
  font-weight: 600;
}

.plan-day__list {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
