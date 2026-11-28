<script setup lang="ts">
/**
 * Study plan (`/practice/plan`, SPEC 6.16): month calendar, the tasks of the selected day,
 * common tasks (templates), the task dialog and the plan generator with undo.
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { useToastWithHistory } from 'src/composables/useToastHistory';
import type { PlanGenerateResult, PlanTask } from 'src/models/practice-plan';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import PlanDayPanel from '../plan/PlanDayPanel.vue';
import PlanGeneratedNotice from '../plan/PlanGeneratedNotice.vue';
import PlanGeneratorDialog from '../plan/PlanGeneratorDialog.vue';
import PlanMonthCalendar from '../plan/PlanMonthCalendar.vue';
import PlanTaskDialog from '../plan/PlanTaskDialog.vue';
import PlanTemplatesSection from '../plan/PlanTemplatesSection.vue';
import type { PlanRowAction, PlanTaskDraft } from '../plan/plan-view-types';
import { usePlanCalendar } from '../plan/usePlanCalendar';
import { usePlanLabels } from '../plan/usePlanLabels';
import { usePlanTaskActions } from '../plan/usePlanTaskActions';
import type { PlanSaveKind } from '../plan/usePlanTaskDialog';

const { t } = useI18n();
const toast = useToastWithHistory();
const calendar = usePlanCalendar();
const { today, month, selected, summaries } = calendar;
const { loading: planLoading, error: planError, reload: reloadPlan } = calendar.plan;
const templates = useAsyncResource(() => PracticePlanApi.listTemplates());
const { loading: templatesLoading, error: templatesError, reload: reloadTemplates } = templates;
const { describe } = usePlanLabels();

const taskDialogVisible = ref(false);
const taskDraft = ref<PlanTaskDraft>({ mode: 'add', date: today.value });
const generatorVisible = ref(false);
/** The newest generated plan; `replaced` plans cannot be undone. */
const generated = ref<{ result: PlanGenerateResult; replaced: boolean }>();

function templateSaved(): void {
  toast.add({ severity: 'success', summary: t('practice.plan.templates.saved'), life: 3000 });
  void reloadTemplates();
}

const actions = usePlanTaskActions({
  onTasksChanged: () => void reloadPlan(),
  onTemplatesChanged: (change) => (change === 'added' ? templateSaved() : void reloadTemplates()),
  onCompletion: calendar.patchCompletion,
});
const { states } = actions;

const rowState = (taskId: number) => states.value[taskId] ?? { busy: false, error: undefined };

const dayItems = computed(() =>
  calendar.selectedTasks.value.map((entry) => ({
    ...entry,
    ...rowState(entry.task.id),
    description: describe(entry.task),
  })),
);
const templateItems = computed(() =>
  (templates.data.value?.tasks ?? []).map((task) => ({
    task,
    ...rowState(task.id),
    description: describe(task),
  })),
);

function openTask(draft: PlanTaskDraft): void {
  taskDraft.value = draft;
  taskDialogVisible.value = true;
}

const ROW_ACTIONS: Record<PlanRowAction, (task: PlanTask) => void> = {
  start: actions.start,
  edit: (task) => openTask({ mode: 'edit', task }),
  saveTemplate: actions.saveAsTemplate,
  remove: actions.remove,
  removePlan: actions.removePlan,
};

function onTaskSaved(kind: PlanSaveKind): void {
  if (kind === 'template') templateSaved();
  else void reloadPlan();
}

function onGenerated(result: PlanGenerateResult, replaced: boolean): void {
  generatorVisible.value = false;
  generated.value = { result, replaced };
  const first = result.tasks.map((task) => task.startDate).sort()[0];
  calendar.revealDate(first ?? selected.value);
}

function onUndone(): void {
  generated.value = undefined;
  void reloadPlan();
}

/** Plans start today at the earliest. */
const generatorDate = computed(() => (selected.value > today.value ? selected.value : today.value));
</script>

<template>
  <div class="plan-view">
    <div class="plan-view__toolbar">
      <p class="plan-view__intro">{{ t('practice.plan.intro') }}</p>
      <Button
        :label="t('practice.plan.actions.generate')"
        icon="pi pi-sparkles"
        severity="secondary"
        outlined
        @click="generatorVisible = true"
      />
    </div>
    <PlanGeneratedNotice
      v-if="generated"
      :result="generated.result"
      :undoable="!generated.replaced"
      @undone="onUndone"
      @dismiss="generated = undefined"
    />
    <div class="plan-view__layout">
      <PlanMonthCalendar
        :month="month"
        :selected="selected"
        :today="today"
        :summaries="summaries"
        @select="calendar.select"
        @show-date="calendar.showDate"
        @show-month="calendar.showMonth"
        @today="calendar.showToday"
      />
      <PlanDayPanel
        :date="selected"
        :today="today"
        :items="dayItems"
        :loading="planLoading"
        :error="planError"
        @retry="reloadPlan"
        @add="openTask({ mode: 'add', date: selected })"
        @toggle="(task, completed) => actions.toggle(task, selected, completed)"
        @action="(action, task) => ROW_ACTIONS[action](task)"
      />
    </div>
    <PlanTemplatesSection
      :items="templateItems"
      :loading="templatesLoading"
      :error="templatesError"
      @retry="reloadTemplates"
      @use="(task) => openTask({ mode: 'fromTemplate', task, date: selected })"
      @remove="actions.removeTemplate"
    />
    <PlanTaskDialog v-model:visible="taskDialogVisible" :draft="taskDraft" @saved="onTaskSaved" />
    <PlanGeneratorDialog
      v-model:visible="generatorVisible"
      :default-date="generatorDate"
      @generated="onGenerated"
    />
  </div>
</template>

<style scoped>
.plan-view {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
  container-type: inline-size;
}

.plan-view__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1rem;
}

.plan-view__intro {
  flex: 1 1 18rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.88rem;
  line-height: 1.5;
}

.plan-view__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

@container (min-width: 52rem) {
  .plan-view__layout {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  }
}
</style>
