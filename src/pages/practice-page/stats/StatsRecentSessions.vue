<script setup lang="ts">
/** The newest practice sessions, loaded on their own; an unfinished word session reopens. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { PracticeSession } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import StatsSessionRow from './StatsSessionRow.vue';
import {
  RECENT_SESSION_LIMIT,
  isResumableWordSession,
  isWordSession,
  type SessionRow,
} from './recent-sessions';
import { accuracyOf } from './stats-values';
import { useStatsFormat } from './useStatsFormat';

const { t } = useI18n();
const labels = usePracticeLabels();
const { openWordSession } = usePracticeNavigation();
const format = useStatsFormat();

const { data, loading, error, reload } = useAsyncResource(() =>
  PracticeApi.listSessions({ limit: RECENT_SESSION_LIMIT }),
);

/** A word session names its mode; an activity names its kind unless the title already does. */
function modeText(session: PracticeSession, title: string): string {
  if (isWordSession(session)) return labels.modeLabel(session.mode);
  const kind = labels.kindLabel(session.kind);
  return kind === title ? '' : kind;
}

function toRow(session: PracticeSession): SessionRow {
  const title = labels.sessionTitle(session);
  const accuracy = accuracyOf(session.correctItems, session.wrongItems);
  return {
    id: session.id,
    title,
    mode: modeText(session, title),
    date: format.timestamp(session.startedAt),
    duration: format.duration(session.activeMs),
    accuracy: accuracy === undefined ? t('practice.stats.noValue') : format.percent(accuracy),
    resumable: isResumableWordSession(session),
  };
}

const rows = computed(() => (data.value?.sessions ?? []).map(toRow));
</script>

<template>
  <section class="stats-recent">
    <PracticeSectionHeader :title="t('practice.stats.recent.title')" />
    <PracticeAsyncState
      :loading="loading"
      :error="error"
      :empty="rows.length === 0"
      :empty-text="t('practice.stats.recent.empty')"
      @retry="reload"
    >
      <ul class="stats-recent__list">
        <li v-for="row in rows" :key="row.id">
          <StatsSessionRow :row="row" @open="openWordSession(row.id)" />
        </li>
      </ul>
    </PracticeAsyncState>
  </section>
</template>

<style scoped>
.stats-recent {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  container: stats-recent / inline-size;
}

/* One grid for all rows (text | figures | action); each row takes its columns as a subgrid. */
.stats-recent__list {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-panel);
  list-style: none;
}

.stats-recent__list > li {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
}

.stats-recent__list > li + li {
  border-top: 1px solid var(--white-opacity-6);
}
</style>
