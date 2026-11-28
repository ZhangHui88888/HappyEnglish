<script setup lang="ts">
/** End of a drill: accuracy, counts, time, whether the result was stored, the missed items. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { DrillSummary } from 'src/services/practice/drills/drill-session';
import type { DrillSaveState } from './drill-save';
import DrillMissedList from './DrillMissedList.vue';
import DrillSaveStatus from './DrillSaveStatus.vue';

const props = defineProps<{
  summary: DrillSummary;
  activeMs: number;
  saveState: DrillSaveState;
  saveError: unknown;
}>();

const emit = defineEmits<{ retrySave: []; restart: [scope: 'all' | 'missed']; back: [] }>();

const { t } = useI18n();

const accuracy = computed(() => {
  const share = props.summary.accuracy;
  return share === null
    ? '—'
    : t('practice.common.units.percent', { count: Math.round(share * 100) });
});
const duration = computed(() => {
  const seconds = Math.round(props.activeMs / 1000);
  return seconds < 60
    ? t('practice.common.units.seconds', { count: seconds })
    : t('practice.common.units.minutes', { count: Math.round(seconds / 60) });
});
const stats = computed(() => [
  { key: 'correct', label: t('practice.common.labels.correct'), value: props.summary.correct },
  { key: 'wrong', label: t('practice.common.labels.wrong'), value: props.summary.wrong },
  { key: 'skipped', label: t('practice.drills.session.skipped'), value: props.summary.skipped },
  { key: 'time', label: t('practice.common.labels.time'), value: duration.value },
]);
const hasMissed = computed(() => props.summary.missed.length > 0);
</script>

<template>
  <section class="drill-summary" aria-labelledby="drill-summary-title">
    <header class="drill-summary__head">
      <h2 id="drill-summary-title" class="drill-summary__title">
        {{ t('practice.drills.session.complete') }}
      </h2>
      <p class="drill-summary__accuracy">
        <span class="drill-summary__accuracy-value">{{ accuracy }}</span>
        <span class="drill-summary__accuracy-label">{{
          t('practice.common.labels.accuracy')
        }}</span>
      </p>
    </header>
    <dl class="drill-summary__stats">
      <div v-for="stat in stats" :key="stat.key" class="drill-summary__stat">
        <dt class="drill-summary__stat-label">{{ stat.label }}</dt>
        <dd class="drill-summary__stat-value">{{ stat.value }}</dd>
      </div>
    </dl>
    <DrillSaveStatus :state="saveState" :error="saveError" @retry="emit('retrySave')" />
    <section class="drill-summary__review" aria-labelledby="drill-summary-review">
      <h3 id="drill-summary-review" class="drill-summary__subtitle">
        {{ t('practice.drills.session.review') }}
      </h3>
      <DrillMissedList v-if="hasMissed" :results="summary.missed" />
      <p v-else class="drill-summary__all-right">{{ t('practice.drills.session.allRight') }}</p>
    </section>
    <div class="drill-summary__actions">
      <Button
        v-if="hasMissed"
        icon="pi pi-replay"
        :label="t('practice.drills.session.practiceMissed')"
        @click="emit('restart', 'missed')"
      />
      <Button
        icon="pi pi-refresh"
        :outlined="hasMissed"
        :label="t('practice.drills.session.newDrill')"
        @click="emit('restart', 'all')"
      />
      <Button
        text
        icon="pi pi-arrow-left"
        :label="t('practice.drills.session.backToDrills')"
        @click="emit('back')"
      />
    </div>
  </section>
</template>

<style scoped>
.drill-summary {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  width: 100%;
  max-width: 40rem;
  margin: 0 auto;
  padding: 1rem 0 2rem;
}

.drill-summary__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.drill-summary__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 650;
}

.drill-summary__accuracy {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin: 0;
}

.drill-summary__accuracy-value {
  color: var(--ui-accent);
  font-size: 2.4rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.drill-summary__accuracy-label {
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.drill-summary__stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 7rem), 1fr));
  gap: 0.6rem;
  margin: 0;
}

.drill-summary__stat {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.7rem 0.85rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-card);
}

.drill-summary__stat-label {
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.drill-summary__stat-value {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.drill-summary__review {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.drill-summary__subtitle {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.drill-summary__all-right {
  margin: 0;
  color: var(--color-success);
  font-size: 0.9rem;
}

.drill-summary__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}
</style>
