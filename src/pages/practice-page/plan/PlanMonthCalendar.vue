<script setup lang="ts">
/**
 * Hand-built month calendar (SPEC 6.16): Monday-first weeks, weekday and month names from
 * `Intl`, done / planned counts per day. Arrow keys, Home / End and Page Up / Down move the
 * selected day (one tab stop for the whole grid).
 */
import { computed, nextTick, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import {
  addMonths,
  isMonthKey,
  monthWeeks,
  moveDate,
  type CalendarDay,
} from 'src/services/practice/plan/plan-calendar';
import { formatLocalDate, monthTitle, weekdayNames } from 'src/services/practice/plan/plan-format';
import type { DaySummary } from 'src/services/practice/plan/plan-occurrence';

const props = defineProps<{
  month: string;
  selected: string;
  today: string;
  summaries: Map<string, DaySummary>;
}>();
const emit = defineEmits<{
  select: [date: string];
  /** Selects the day and shows its month (Page Up / Down). */
  showDate: [date: string];
  showMonth: [month: string];
  today: [];
}>();

interface CalendarCell extends CalendarDay {
  label: string;
  /** "done/planned", `''` without tasks. */
  badge: string;
  complete: boolean;
  classes: Record<string, boolean>;
  tabindex: number;
  current: 'date' | undefined;
}

const { t, locale } = useI18n();
const titleId = useId();
const grid = ref<HTMLElement | null>(null);

const title = computed(() => monthTitle(props.month, locale.value));
const weekdays = computed(() => {
  const long = weekdayNames(locale.value, 'long');
  return weekdayNames(locale.value, 'short').map((label, index) => ({
    label,
    name: long[index] ?? label,
  }));
});

function cellOf(day: CalendarDay): CalendarCell {
  const summary = props.summaries.get(day.date);
  const total = summary?.total ?? 0;
  const done = summary?.done ?? 0;
  const date = formatLocalDate(day.date, locale.value, { dateStyle: 'full' });
  const selected = day.date === props.selected;
  const today = day.date === props.today;
  return {
    ...day,
    label: total > 0 ? t('practice.plan.calendar.daySummary', { date, count: total, done }) : date,
    badge: total > 0 ? `${done}/${total}` : '',
    complete: total > 0 && done === total,
    classes: { 'is-outside': !day.inMonth, 'is-today': today, 'is-selected': selected },
    tabindex: selected ? 0 : -1,
    current: today ? 'date' : undefined,
  };
}

const weeks = computed(() =>
  monthWeeks(props.month).map((days) => ({ key: days[0]?.date ?? '', cells: days.map(cellOf) })),
);

function onKeydown(event: KeyboardEvent): void {
  const next = moveDate(props.selected, event.key);
  if (next === undefined) return;
  event.preventDefault();
  // A month key shows the new month even when its day is a leading or trailing day of this grid.
  if (isMonthKey(event.key)) emit('showDate', next);
  else emit('select', next);
  // The month may change with the selection: focus the day once the grid shows it.
  void nextTick(() => grid.value?.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus());
}
</script>

<template>
  <section class="plan-calendar" :aria-labelledby="titleId">
    <header class="plan-calendar__header">
      <Button
        icon="pi pi-chevron-left"
        text
        rounded
        severity="secondary"
        :aria-label="t('practice.plan.actions.previousMonth')"
        @click="emit('showMonth', addMonths(month, -1))"
      />
      <h2 :id="titleId" class="plan-calendar__title" aria-live="polite">{{ title }}</h2>
      <Button
        icon="pi pi-chevron-right"
        text
        rounded
        severity="secondary"
        :aria-label="t('practice.plan.actions.nextMonth')"
        @click="emit('showMonth', addMonths(month, 1))"
      />
      <Button
        class="plan-calendar__today"
        icon="pi pi-calendar"
        :label="t('practice.plan.actions.backToToday')"
        size="small"
        severity="secondary"
        outlined
        @click="emit('today')"
      />
    </header>
    <div
      ref="grid"
      class="plan-calendar__grid"
      role="grid"
      :aria-labelledby="titleId"
      @keydown="onKeydown"
    >
      <div class="plan-calendar__row" role="row">
        <span
          v-for="weekday in weekdays"
          :key="weekday.name"
          class="plan-calendar__weekday"
          role="columnheader"
          :aria-label="weekday.name"
        >
          {{ weekday.label }}
        </span>
      </div>
      <div v-for="week in weeks" :key="week.key" class="plan-calendar__row" role="row">
        <div
          v-for="cell in week.cells"
          :key="cell.date"
          role="gridcell"
          :aria-selected="cell.classes['is-selected']"
        >
          <button
            type="button"
            class="plan-calendar__day"
            :class="cell.classes"
            :data-date="cell.date"
            :tabindex="cell.tabindex"
            :aria-label="cell.label"
            :aria-current="cell.current"
            @click="emit('select', cell.date)"
          >
            <span class="plan-calendar__number" aria-hidden="true">{{ cell.day }}</span>
            <span
              v-if="cell.badge"
              class="plan-calendar__badge"
              :class="{ 'is-complete': cell.complete }"
              aria-hidden="true"
            >
              {{ cell.badge }}
            </span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.plan-calendar {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  padding: 1rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-panel);
}

.plan-calendar__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}

.plan-calendar__title {
  flex: 1 1 8rem;
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 1.05rem;
  font-weight: 650;
  text-align: center;
}

.plan-calendar__today {
  margin-left: auto;
}

.plan-calendar__grid {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.plan-calendar__row {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.25rem;
}

.plan-calendar__weekday {
  padding: 0.2rem 0;
  overflow: hidden;
  color: var(--ui-muted);
  font-size: 0.75rem;
  font-weight: 600;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.plan-calendar__day {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 0.2rem;
  width: 100%;
  min-height: 3.2rem;
  padding: 0.35rem 0.1rem;
  border: 1px solid transparent;
  border-radius: 10px;
  background: var(--white-opacity-3);
  color: rgb(var(--ui-ink));
  font: inherit;
  cursor: pointer;
}

.plan-calendar__day:hover {
  border-color: var(--ui-border);
}

.plan-calendar__day:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: 2px;
}

.plan-calendar__day.is-outside {
  background: transparent;
  color: var(--ui-muted);
}

.plan-calendar__day.is-selected {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.plan-calendar__number {
  display: inline-grid;
  place-items: center;
  min-width: 1.6rem;
  height: 1.6rem;
  border-radius: 999px;
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

.plan-calendar__day.is-today .plan-calendar__number {
  background: var(--ui-button);
  color: var(--ui-button-text);
  font-weight: 700;
}

.plan-calendar__badge {
  padding: 0 0.35rem;
  border-radius: 999px;
  background: var(--white-opacity-10);
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
  line-height: 1.5;
}

.plan-calendar__badge.is-complete {
  background: var(--color-success-opacity-12);
  color: var(--color-success);
}

@media (prefers-reduced-motion: no-preference) {
  .plan-calendar__day {
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease;
  }
}
</style>
