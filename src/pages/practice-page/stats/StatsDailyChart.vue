<script setup lang="ts">
/**
 * Words and minutes per day as two column panels on one date axis: two measures with two scales,
 * never one plot with two y-axes. The readout above the plot shows the hovered day (otherwise the
 * newest one); the table twin below is read by screen readers and can be shown on request.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { DailyStat } from 'src/models/practice';
import StatsDailyPlot from './StatsDailyPlot.vue';
import StatsDailyTable from './StatsDailyTable.vue';
import { useStatsFormat } from './useStatsFormat';

const props = defineProps<{ days: DailyStat[]; period: string }>();

const { t } = useI18n();
const format = useStatsFormat();

const showTable = ref(false);
const lastIndex = computed(() => props.days.length - 1);
const activeIndex = ref(lastIndex.value);
watch(lastIndex, (index) => {
  activeIndex.value = index;
});

const summary = computed(() => t('practice.stats.chart.summary', { range: props.period }));

const readout = computed(() => {
  const day = props.days[activeIndex.value] ?? props.days[lastIndex.value];
  if (!day) return undefined;
  return {
    date: format.day(day.date),
    items: [
      { key: 'words', label: t('practice.stats.chart.words'), value: format.count(day.words) },
      {
        key: 'newWords',
        label: t('practice.stats.chart.newWords'),
        value: format.count(day.newWords),
      },
      {
        key: 'minutes',
        label: t('practice.stats.chart.minutes'),
        value: format.minutes(day.activeMs),
      },
    ],
  };
});

const tableToggle = computed(() =>
  showTable.value
    ? { icon: 'pi pi-chart-bar', label: t('practice.stats.chart.hideTable') }
    : { icon: 'pi pi-table', label: t('practice.stats.chart.showTable') },
);
</script>

<template>
  <figure class="stats-chart">
    <figcaption class="stats-chart__header">
      <span class="stats-chart__title">{{ t('practice.stats.chart.title') }}</span>
      <Button
        text
        size="small"
        :icon="tableToggle.icon"
        :label="tableToggle.label"
        :aria-pressed="showTable"
        @click="showTable = !showTable"
      />
    </figcaption>
    <p v-if="readout" class="stats-chart__readout">
      <span class="stats-chart__readout-date">{{ readout.date }}</span>
      <span v-for="item in readout.items" :key="item.key" class="stats-chart__readout-item">
        {{ item.label }} <strong>{{ item.value }}</strong>
      </span>
    </p>
    <StatsDailyPlot v-model:active="activeIndex" :days="days" :label="summary" />
    <StatsDailyTable :days="days" :caption="summary" :visible="showTable" />
  </figure>
</template>

<style scoped>
.stats-chart {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  min-width: 0;
  margin: 0;
  padding: 0.85rem 1.1rem 0.95rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-panel);
}

/* Narrow and long-worded: the table toggle moves under the title instead of breaking its label. */
.stats-chart__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem 0.5rem;
}

.stats-chart__header :deep(.p-button) {
  white-space: nowrap;
}

.stats-chart__title {
  color: rgb(var(--ui-ink));
  font-size: 0.92rem;
  font-weight: 600;
}

.stats-chart__readout {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.2rem 0.9rem;
  min-height: 1.4rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.82rem;
}

.stats-chart__readout-date {
  color: rgb(var(--ui-ink));
  font-weight: 600;
}

.stats-chart__readout-item strong {
  color: rgb(var(--ui-ink));
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
</style>
