<script setup lang="ts">
/** The period switch and everything it scopes: the daily chart and the time per activity. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import type { DailyStat, StatsOverview } from 'src/models/practice';
import StatsDailyChart from './StatsDailyChart.vue';
import StatsKindBars from './StatsKindBars.vue';
import StatsRangeSwitch from './StatsRangeSwitch.vue';
import { useStatsFormat } from './useStatsFormat';

const props = defineProps<{ daily: DailyStat[]; byKind: StatsOverview['byKind'] }>();
const days = defineModel<number>('days', { required: true });

const { t } = useI18n();
const format = useStatsFormat();

/** First to last day of the window, e.g. "Nov 22 – 28". */
const period = computed(() => {
  const first = props.daily[0];
  const last = props.daily[props.daily.length - 1];
  return first && last ? format.dayRange(first.date, last.date) : '';
});
</script>

<template>
  <section class="stats-activity">
    <PracticeSectionHeader :title="t('practice.stats.activity.title')" :subtitle="period">
      <template #actions>
        <StatsRangeSwitch v-model="days" />
      </template>
    </PracticeSectionHeader>
    <div class="stats-activity__grid">
      <StatsDailyChart :days="daily" :period="period" />
      <StatsKindBars :by-kind="byKind" />
    </div>
  </section>
</template>

<style scoped>
.stats-activity {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  container-type: inline-size;
}

.stats-activity__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: 0.85rem;
}

@container (min-width: 56rem) {
  .stats-activity__grid {
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  }
}
</style>
