import { ref, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PlanTask } from 'src/models/practice-plan';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { taskInputFromTask } from 'src/services/practice/plan/plan-task-form';
import type { PlanRowState } from './plan-view-types';
import { usePlanConfirm } from './usePlanConfirm';
import { usePlanTaskStart } from './usePlanTaskStart';

export interface PlanTaskActionHooks {
  /** Tasks were deleted: the calendar must load again. */
  onTasksChanged: () => void;
  /** A template was added or deleted. */
  onTemplatesChanged: (change: 'added' | 'deleted') => void;
  /** A check-in changes (before its request; again when the request fails): patch the plan. */
  onCompletion: (taskId: number, date: string, completed: boolean) => void;
}

export interface PlanTaskActions {
  /** Busy flag and last error per task id (tasks and templates share one id space). */
  states: Ref<Record<number, PlanRowState>>;
  toggle: (task: PlanTask, date: string, completed: boolean) => void;
  start: (task: PlanTask) => void;
  saveAsTemplate: (task: PlanTask) => void;
  remove: (task: PlanTask) => void;
  removePlan: (task: PlanTask) => void;
  removeTemplate: (task: PlanTask) => void;
}

/** Suffix of the confirmation texts `practice.plan.confirm.delete<Target>{Header,Message}`. */
type DeleteTarget = 'Task' | 'Plan' | 'Template';

/** Everything a task row or template card can do; deletions are confirmed first. */
export function usePlanTaskActions(hooks: PlanTaskActionHooks): PlanTaskActions {
  const { t } = useI18n();
  const ask = usePlanConfirm();
  const { start: startTask } = usePlanTaskStart();
  const states = ref<Record<number, PlanRowState>>({});

  const setState = (taskId: number, state: PlanRowState): void => {
    states.value = { ...states.value, [taskId]: state };
  };

  /** Runs one request for a row; its failure is shown inline on that row. */
  const run = async (taskId: number, action: () => Promise<void>): Promise<void> => {
    setState(taskId, { busy: true, error: undefined });
    try {
      await action();
      setState(taskId, { busy: false, error: undefined });
    } catch (error) {
      setState(taskId, { busy: false, error });
    }
  };

  const askDelete = (
    task: PlanTask,
    target: DeleteTarget,
    request: () => Promise<unknown>,
    after: () => void,
  ): void => {
    ask({
      header: t(`practice.plan.confirm.delete${target}Header`),
      message: t(`practice.plan.confirm.delete${target}Message`, { title: task.title }),
      acceptLabel: t('practice.common.actions.delete'),
      accept: () =>
        void run(task.id, async () => {
          await request();
          after();
        }),
    });
  };

  /** Optimistic: the check-in shows at once and is taken back when the request fails. */
  const toggle = (task: PlanTask, date: string, completed: boolean): void => {
    hooks.onCompletion(task.id, date, completed);
    void run(task.id, async () => {
      try {
        await PracticePlanApi.setCompletion(task.id, date, completed);
      } catch (error) {
        hooks.onCompletion(task.id, date, !completed);
        throw error;
      }
    });
  };

  const saveAsTemplate = (task: PlanTask): void => {
    void run(task.id, async () => {
      await PracticePlanApi.createTask(taskInputFromTask(task, true));
      hooks.onTemplatesChanged('added');
    });
  };

  const removePlan = (task: PlanTask): void => {
    const { planId } = task;
    if (planId === undefined) return;
    askDelete(
      task,
      'Plan',
      () => PracticePlanApi.deleteGeneratedPlan(planId),
      hooks.onTasksChanged,
    );
  };

  return {
    states,
    toggle,
    start: (task) => void run(task.id, () => startTask(task)),
    saveAsTemplate,
    remove: (task) =>
      askDelete(task, 'Task', () => PracticePlanApi.deleteTask(task.id), hooks.onTasksChanged),
    removePlan,
    removeTemplate: (task) =>
      askDelete(
        task,
        'Template',
        () => PracticePlanApi.deleteTask(task.id),
        () => hooks.onTemplatesChanged('deleted'),
      ),
  };
}
