<script setup lang="ts">
/** The latest finished drills (activity sessions of kind `drill`), each one repeatable. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { PracticeSession } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import {
  DEFAULT_DRILL_COUNT,
  DRILL_COUNTS,
  isDrillType,
  type DrillType,
} from 'src/services/practice/drills/drill-types';
import { DRILL_ICONS } from './drill-icons';

interface RecentRun {
  id: number;
  /** `undefined` for a mode this version does not know: shown, but not repeatable. */
  type: DrillType | undefined;
  icon: string;
  name: string;
  when: string;
  accuracy: string;
  score: string;
  /** Size of a repeat: the run's own size, or the default for a "missed items" run. */
  count: number;
}

const RECENT_LIMIT = 10;

const emit = defineEmits<{ again: [type: DrillType, count: number] }>();

const { t, locale } = useI18n();
const { sessionTitle } = usePracticeLabels();
const runs = useAsyncResource(() =>
  PracticeApi.listSessions({ kind: 'drill', limit: RECENT_LIMIT }),
);
const { loading, error, reload } = runs;

const dateFormat = computed(
  () => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }),
);

function accuracyOf(session: PracticeSession): string {
  const answered = session.correctItems + session.wrongItems;
  if (answered === 0) return '—';
  const percent = Math.round((session.correctItems / answered) * 100);
  return t('practice.common.units.percent', { count: percent });
}

function toRecentRun(session: PracticeSession): RecentRun {
  const type = isDrillType(session.mode) ? session.mode : undefined;
  return {
    id: session.id,
    type,
    icon: type ? DRILL_ICONS[type] : 'pi-headphones',
    name: type ? t(`practice.drills.types.${type}.name`) : sessionTitle(session),
    when: dateFormat.value.format(new Date(session.startedAt)),
    accuracy: accuracyOf(session),
    score: t('practice.drills.view.score', {
      correct: session.correctItems,
      total: session.totalItems,
    }),
    count: DRILL_COUNTS.includes(session.totalItems) ? session.totalItems : DEFAULT_DRILL_COUNT,
  };
}

const rows = computed(() => (runs.data.value?.sessions ?? []).map(toRecentRun));

function again(row: RecentRun): void {
  if (row.type) emit('again', row.type, row.count);
}
</script>

<template>
  <PracticeAsyncState
    :loading="loading"
    :error="error"
    :empty="rows.length === 0"
    :empty-text="t('practice.drills.view.recentEmpty')"
    @retry="reload"
  >
    <ul class="drill-recent-runs">
      <li v-for="row in rows" :key="row.id" class="drill-recent-runs__row">
        <i class="pi drill-recent-runs__icon" :class="row.icon" aria-hidden="true" />
        <div class="drill-recent-runs__main">
          <span :id="`drill-run-${row.id}`" class="drill-recent-runs__name">{{ row.name }}</span>
          <span class="drill-recent-runs__meta">{{ row.when }} · {{ row.score }}</span>
        </div>
        <span class="drill-recent-runs__accuracy">{{ row.accuracy }}</span>
        <Button
          v-if="row.type"
          text
          size="small"
          icon="pi pi-replay"
          :label="t('practice.drills.view.again')"
          :aria-describedby="`drill-run-${row.id}`"
          @click="again(row)"
        />
      </li>
    </ul>
  </PracticeAsyncState>
</template>

<style scoped>
.drill-recent-runs {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
  list-style: none;
}

.drill-recent-runs__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.75rem;
  padding: 0.65rem 1rem;
}

.drill-recent-runs__row + .drill-recent-runs__row {
  border-top: 1px solid var(--ui-border);
}

.drill-recent-runs__icon {
  color: var(--ui-accent);
}

.drill-recent-runs__main {
  display: flex;
  flex: 1 1 12rem;
  flex-direction: column;
  gap: 0.1rem;
  min-width: 0;
}

.drill-recent-runs__name {
  color: rgb(var(--ui-ink));
  font-weight: 600;
}

.drill-recent-runs__meta {
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.drill-recent-runs__accuracy {
  min-width: 3rem;
  color: rgb(var(--ui-ink));
  font-variant-numeric: tabular-nums;
  font-weight: 650;
  text-align: right;
}
</style>
