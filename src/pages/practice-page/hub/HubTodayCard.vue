<script setup lang="ts">
/**
 * "Today": words, new words, minutes and streak of today, with the words of the last days as a
 * small trend line. The statistics are loaded by the hub (the entry grid shows their counters
 * too), so this card only renders their states.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { StatsOverview } from 'src/models/practice';
import { useStatsFormat } from '../stats/useStatsFormat';
import HubCard from './HubCard.vue';
import HubSparkline from './HubSparkline.vue';

const props = defineProps<{
  overview?: StatsOverview | undefined;
  loading: boolean;
  error?: unknown;
}>();
const emit = defineEmits<{ retry: [] }>();

const { t } = useI18n();
const format = useStatsFormat();
const { openView } = usePracticeNavigation();

const figures = computed(() => {
  const overview = props.overview;
  if (!overview) return [];
  const { today, streakDays } = overview;
  return [
    { key: 'words', label: t('practice.hub.today.words'), value: format.count(today.words) },
    {
      key: 'newWords',
      label: t('practice.hub.today.newWords'),
      value: format.count(today.newWords),
    },
    {
      key: 'minutes',
      label: t('practice.hub.today.minutes'),
      value: format.minutes(today.activeMs),
    },
    { key: 'streak', label: t('practice.hub.today.streak'), value: format.count(streakDays) },
  ];
});

const daily = computed(() => props.overview?.daily ?? []);
const trend = computed(() => daily.value.map((day) => day.words));
const range = computed(() => {
  const first = daily.value[0];
  const last = daily.value.at(-1);
  return first && last ? format.dayRange(first.date, last.date) : '';
});
const trendLabel = computed(() =>
  t('practice.hub.today.trend', {
    range: range.value,
    values: trend.value.map(format.count).join(', '),
  }),
);
</script>

<template>
  <HubCard :title="t('practice.hub.today.title')" icon="pi pi-sun">
    <template #aside>
      <Button
        size="small"
        text
        icon="pi pi-angle-right"
        icon-pos="right"
        :label="t('practice.hub.today.openStats')"
        @click="openView('stats')"
      />
    </template>
    <PracticeAsyncState :loading="loading && !overview" :error="error" @retry="emit('retry')">
      <div v-if="overview" class="hub-today">
        <dl class="hub-today__figures">
          <div
            v-for="figure in figures"
            :key="figure.key"
            class="hub-today__figure"
            :data-figure="figure.key"
          >
            <dt class="hub-today__label">{{ figure.label }}</dt>
            <dd class="hub-today__value">{{ figure.value }}</dd>
          </div>
        </dl>
        <figure v-if="trend.length > 0" class="hub-today__trend">
          <HubSparkline :values="trend" :label="trendLabel" />
          <figcaption class="hub-today__caption">
            {{ t('practice.hub.today.trendCaption', { range }) }}
          </figcaption>
        </figure>
      </div>
    </PracticeAsyncState>
  </HubCard>
</template>

<style scoped>
.hub-today {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.hub-today__figures {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr));
  gap: 0.5rem;
  margin: 0;
}

.hub-today__figure {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
  padding: 0.55rem 0.7rem;
  background: var(--white-opacity-4);
  border-radius: 12px;
}

.hub-today__label {
  color: var(--ui-muted);
  font-size: 0.76rem;
  line-height: 1.3;
}

.hub-today__value {
  margin: 0;
  font-size: 1.45rem;
  font-weight: 650;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.hub-today__trend {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.35rem 1rem;
  margin: 0;
}

.hub-today__caption {
  color: var(--ui-muted);
  font-size: 0.76rem;
}
</style>
