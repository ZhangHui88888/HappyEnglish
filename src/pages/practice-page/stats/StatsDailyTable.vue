<script setup lang="ts">
/**
 * Table twin of the daily chart, newest day first. Until the user shows it, it is visually hidden
 * but still read by screen readers, so no value depends on seeing the chart.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DailyStat } from 'src/models/practice';
import { accuracyOf } from './stats-values';
import { useStatsFormat } from './useStatsFormat';

const props = defineProps<{ days: DailyStat[]; caption: string; visible: boolean }>();

const { t } = useI18n();
const format = useStatsFormat();

const columns = computed(() => [
  t('practice.stats.chart.words'),
  t('practice.stats.chart.newWords'),
  t('practice.stats.chart.minutes'),
  t('practice.stats.chart.sessions'),
  t('practice.common.labels.accuracy'),
]);

function accuracyText(day: DailyStat): string {
  const accuracy = accuracyOf(day.correct, day.attempts - day.correct);
  return accuracy === undefined ? t('practice.stats.noValue') : format.percent(accuracy);
}

const rows = computed(() =>
  [...props.days].reverse().map((day) => ({
    date: day.date,
    label: format.day(day.date),
    cells: [
      format.count(day.words),
      format.count(day.newWords),
      format.minutes(day.activeMs),
      format.count(day.sessions),
      accuracyText(day),
    ],
  })),
);
</script>

<template>
  <div class="stats-table" :class="{ 'stats-table--hidden': !visible }">
    <table class="stats-table__table">
      <caption class="stats-table__caption">
        {{
          caption
        }}
      </caption>
      <thead>
        <tr>
          <th scope="col">{{ t('practice.common.labels.date') }}</th>
          <th v-for="column in columns" :key="column" scope="col">{{ column }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.date">
          <th scope="row">{{ row.label }}</th>
          <td v-for="(cell, index) in row.cells" :key="index">{{ cell }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.stats-table {
  overflow-x: auto;
  border-top: 1px solid var(--ui-border);
}

.stats-table--hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.stats-table__table {
  width: 100%;
  border-collapse: collapse;
  color: rgb(var(--ui-ink));
  font-size: 0.82rem;
}

.stats-table__caption {
  padding: 0.5rem 0;
  color: var(--ui-muted);
  font-size: 0.78rem;
  text-align: start;
}

.stats-table th,
.stats-table td {
  padding: 0.35rem 0.6rem;
  border-bottom: 1px solid var(--white-opacity-6);
  text-align: end;
  white-space: nowrap;
}

.stats-table th[scope='row'],
.stats-table thead th:first-child {
  text-align: start;
}

.stats-table thead th {
  color: var(--ui-muted);
  font-weight: 500;
}

.stats-table td {
  font-variant-numeric: tabular-nums;
}
</style>
