<script setup lang="ts">
/** Today's and all-time figures: words, minutes, streak, practised words, minutes, active days. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { StatsOverview } from 'src/models/practice';
import { useStatsFormat } from './useStatsFormat';

interface StatTile {
  key: string;
  icon: string;
  label: string;
  value: string;
  hint?: string;
}

const props = defineProps<{ overview: StatsOverview }>();

const { t } = useI18n();
const format = useStatsFormat();

const tiles = computed<StatTile[]>(() => {
  const { today, totals, streakDays } = props.overview;
  return [
    {
      key: 'todayWords',
      icon: 'pi-book',
      label: t('practice.stats.tiles.todayWords'),
      value: format.count(today.words),
      hint: t('practice.stats.tiles.newWords', { count: format.count(today.newWords) }),
    },
    {
      key: 'todayMinutes',
      icon: 'pi-clock',
      label: t('practice.stats.tiles.todayMinutes'),
      value: format.minutes(today.activeMs),
    },
    {
      key: 'streak',
      icon: 'pi-bolt',
      label: t('practice.stats.tiles.streak'),
      value: format.count(streakDays),
    },
    {
      key: 'totalWords',
      icon: 'pi-bookmark',
      label: t('practice.stats.tiles.totalWords'),
      value: format.count(totals.words),
    },
    {
      key: 'totalMinutes',
      icon: 'pi-stopwatch',
      label: t('practice.stats.tiles.totalMinutes'),
      value: format.minutes(totals.activeMs),
    },
    {
      key: 'activeDays',
      icon: 'pi-calendar',
      label: t('practice.stats.tiles.activeDays'),
      value: format.count(totals.activeDays),
    },
  ];
});
</script>

<template>
  <section class="stats-tiles" :aria-label="t('practice.stats.tiles.label')">
    <dl class="stats-tiles__grid">
      <div v-for="tile in tiles" :key="tile.key" class="stats-tiles__tile" :data-tile="tile.key">
        <dt class="stats-tiles__label">
          <i class="pi" :class="tile.icon" aria-hidden="true" />
          <span>{{ tile.label }}</span>
        </dt>
        <dd class="stats-tiles__value">{{ tile.value }}</dd>
        <dd v-if="tile.hint" class="stats-tiles__hint">{{ tile.hint }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.stats-tiles__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9.25rem, 1fr));
  gap: 0.75rem;
  margin: 0;
}

.stats-tiles__tile {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 0;
  padding: 0.85rem 1rem 0.9rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-panel);
}

.stats-tiles__label {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--ui-muted);
  font-size: 0.8rem;
  line-height: 1.3;
}

.stats-tiles__label .pi {
  flex-shrink: 0;
  color: var(--ui-accent);
  font-size: 0.8rem;
}

.stats-tiles__value {
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 1.65rem;
  font-weight: 650;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

.stats-tiles__hint {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.78rem;
}
</style>
