import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import type { PlanRange } from 'src/models/practice-plan';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import {
  datesBetween,
  firstDayOf,
  monthOf,
  visibleRange,
} from 'src/services/practice/plan/plan-calendar';
import {
  dayTasks,
  summarizeDays,
  type DaySummary,
  type PlanDayTask,
} from 'src/services/practice/plan/plan-occurrence';
import { useLocalToday } from './useLocalToday';

export interface PlanCalendar {
  /** Today's local date; it follows the clock while the view stays open. */
  today: Readonly<Ref<string>>;
  /** Shown month, `YYYY-MM`. */
  month: Ref<string>;
  /** Selected day; always inside the shown weeks. */
  selected: Ref<string>;
  /** Tasks, check-ins and hints of the shown weeks. */
  plan: AsyncResource<PlanRange>;
  /** Per shown day; empty while the plan is loading or failed. */
  summaries: ComputedRef<Map<string, DaySummary>>;
  /** Tasks of the selected day; empty while the plan is loading or failed. */
  selectedTasks: ComputedRef<PlanDayTask[]>;
  showMonth: (month: string) => void;
  showToday: () => void;
  select: (date: string) => void;
  /** Selects `date` and shows its month. */
  showDate: (date: string) => void;
  /** Selects `date` (switching the month when needed) and loads the plan again. */
  revealDate: (date: string) => void;
  patchCompletion: (taskId: number, date: string, completed: boolean) => void;
}

/**
 * State of the month calendar: the shown month, the selected day and the plan of the visible
 * weeks (`getPlanRange` with at most 6 weeks, below the 100-day limit), reloaded per month.
 * When the date changes while the view is open, a selection on the old today moves along.
 */
export function usePlanCalendar(): PlanCalendar {
  const today = useLocalToday();
  const month = ref(monthOf(today.value));
  const selected = ref(today.value);
  const range = computed(() => visibleRange(month.value));
  const plan = useAsyncResource(
    () => PracticePlanApi.getPlanRange(range.value.from, range.value.to),
    { immediate: false },
  );
  watch(month, () => void plan.reload(), { immediate: true });

  /** The plan only while it is current: a failure must never look like a day without tasks. */
  const current = computed(() =>
    plan.loading.value || plan.error.value !== undefined ? undefined : plan.data.value,
  );
  const summaries = computed(() => {
    const data = current.value;
    if (!data) return new Map<string, DaySummary>();
    return summarizeDays(data, datesBetween(range.value.from, range.value.to));
  });
  const selectedTasks = computed(() =>
    current.value ? dayTasks(current.value, selected.value) : [],
  );

  const showMonth = (next: string): void => {
    month.value = next;
    selected.value = next === monthOf(today.value) ? today.value : firstDayOf(next);
  };

  const select = (date: string): void => {
    selected.value = date;
    const { from, to } = range.value;
    if (date < from || date > to) month.value = monthOf(date);
  };

  const showDate = (date: string): void => {
    selected.value = date;
    month.value = monthOf(date);
  };

  const revealDate = (date: string): void => {
    const shown = month.value;
    showDate(date);
    if (month.value === shown) void plan.reload();
  };

  watch(today, (next, previous) => {
    if (selected.value === previous) showDate(next);
  });

  const patchCompletion = (taskId: number, date: string, completed: boolean): void => {
    const data = plan.data.value;
    if (!data) return;
    const others = data.completions.filter(
      (entry) => entry.taskId !== taskId || entry.date !== date,
    );
    data.completions = completed ? [...others, { taskId, date }] : others;
  };

  return {
    today,
    month,
    selected,
    plan,
    summaries,
    selectedTasks,
    showMonth,
    showToday: () => showMonth(monthOf(today.value)),
    select,
    showDate,
    revealDate,
    patchCompletion,
  };
}
