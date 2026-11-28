<script setup lang="ts">
/** The last typing runs (speed, accuracy, date, mode; score for the game), newest first. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { PracticeApi } from 'src/services/practice-api';
import { bestWpm, TYPING_HISTORY_SIZE, useTypingHistoryRows } from './typing-history';

const { t } = useI18n();
const toRows = useTypingHistoryRows();

const { data, loading, error, reload } = useAsyncResource(() =>
  PracticeApi.listSessions({ kind: 'typing', limit: TYPING_HISTORY_SIZE }),
);

const sessions = computed(() => data.value?.sessions ?? []);
const rows = computed(() => toRows(sessions.value));
const subtitle = computed(() => {
  const best = bestWpm(sessions.value);
  return best === undefined ? '' : t('practice.typing.view.historyBest', { count: best });
});
</script>

<template>
  <section class="typing-history">
    <PracticeSectionHeader :title="t('practice.typing.view.historyTitle')" :subtitle="subtitle" />
    <PracticeAsyncState
      :loading="loading"
      :error="error"
      :empty="rows.length === 0"
      :empty-text="t('practice.typing.view.historyEmpty')"
      @retry="reload"
    >
      <ul class="typing-history__list">
        <li v-for="row in rows" :key="row.id" class="typing-history__row">
          <div class="typing-history__main">
            <span class="typing-history__title">{{ row.title }}</span>
            <span class="typing-history__meta">{{ row.date }} · {{ row.mode }}</span>
          </div>
          <div class="typing-history__figures">
            <span class="typing-history__wpm">{{ row.wpm }}</span>
            <span :title="t('practice.common.labels.accuracy')">{{ row.accuracy }}</span>
            <span v-if="row.score">{{ row.score }}</span>
          </div>
        </li>
      </ul>
    </PracticeAsyncState>
  </section>
</template>

<style scoped>
.typing-history {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.typing-history__list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  list-style: none;
}

.typing-history__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem 1rem;
  padding: 0.65rem 0.9rem;
  background: var(--ui-card);
}

.typing-history__row + .typing-history__row {
  border-top: 1px solid var(--ui-border);
}

.typing-history__main {
  display: flex;
  flex: 1 1 14rem;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.typing-history__title {
  overflow: hidden;
  font-size: 0.9rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.typing-history__meta {
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.typing-history__figures {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.9rem;
  color: var(--ui-muted);
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.typing-history__wpm {
  color: var(--ui-accent);
  font-size: 1rem;
  font-weight: 650;
}
</style>
