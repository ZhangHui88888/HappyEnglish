<script setup lang="ts">
/** Practice time per activity in the period as ranked horizontal bars, longest first. */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { StatsOverview } from 'src/models/practice';
import { useStatsFormat } from './useStatsFormat';

const props = defineProps<{ byKind: StatsOverview['byKind'] }>();

const { t } = useI18n();
const { kindLabel } = usePracticeLabels();
const format = useStatsFormat();
const headingId = useId();

const rows = computed(() => {
  const longest = Math.max(0, ...props.byKind.map((entry) => entry.activeMs));
  return props.byKind.map((entry) => ({
    kind: entry.kind,
    label: kindLabel(entry.kind),
    share: longest > 0 ? (entry.activeMs / longest) * 100 : 0,
    // Seconds below one minute, like the recent sessions: a short drill is not "0 min".
    time: format.duration(entry.activeMs),
    sessions: t('practice.stats.byKind.sessions', { count: format.count(entry.sessions) }),
  }));
});
</script>

<template>
  <section class="stats-kinds" :aria-labelledby="headingId">
    <h3 :id="headingId" class="stats-kinds__title">{{ t('practice.stats.byKind.title') }}</h3>
    <p v-if="rows.length === 0" class="stats-kinds__empty">
      {{ t('practice.stats.byKind.empty') }}
    </p>
    <ul v-else class="stats-kinds__list">
      <li v-for="row in rows" :key="row.kind" class="stats-kinds__row" :data-kind="row.kind">
        <span class="stats-kinds__name">{{ row.label }}</span>
        <span class="stats-kinds__figures">
          <strong>{{ row.time }}</strong>
          <span>{{ row.sessions }}</span>
        </span>
        <span class="stats-kinds__track" aria-hidden="true">
          <span class="stats-kinds__fill" :style="{ width: `${row.share}%` }" />
        </span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.stats-kinds {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  padding: 0.85rem 1.1rem 1rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-panel);
}

.stats-kinds__title {
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.4;
}

.stats-kinds__empty {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.5;
}

.stats-kinds__list {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.stats-kinds__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    'name figures'
    'track track';
  align-items: baseline;
  gap: 0.3rem 0.75rem;
}

.stats-kinds__name {
  grid-area: name;
  min-width: 0;
  color: rgb(var(--ui-ink));
  font-size: 0.85rem;
}

.stats-kinds__figures {
  display: inline-flex;
  grid-area: figures;
  gap: 0.6rem;
  color: var(--ui-muted);
  font-size: 0.78rem;
  white-space: nowrap;
}

.stats-kinds__figures strong {
  color: rgb(var(--ui-ink));
  font-weight: 600;
}

.stats-kinds__track {
  grid-area: track;
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--white-opacity-6);
}

.stats-kinds__fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--ui-accent);
}
</style>
