<script setup lang="ts">
/**
 * One recent session. A resumable word session gets a "continue" button whose hit area covers
 * the whole row, so the row reads as text for screen readers and still opens on a click. The
 * row is a subgrid of the list (text | figures | action), so the figures of every row line up
 * whether or not the row has a button.
 */
import { useI18n } from 'vue-i18n';
import type { SessionRow } from './recent-sessions';

defineProps<{ row: SessionRow }>();
const emit = defineEmits<{ open: [] }>();

const { t } = useI18n();
</script>

<template>
  <div class="stats-session" :class="{ 'stats-session--resumable': row.resumable }">
    <span class="stats-session__main">
      <span class="stats-session__title">{{ row.title }}</span>
      <span class="stats-session__meta">
        <span v-if="row.mode">{{ row.mode }}</span>
        <span>{{ row.date }}</span>
      </span>
    </span>
    <span class="stats-session__figures">
      <span class="stats-session__figure">
        <span class="stats-session__figure-label">{{ t('practice.common.labels.time') }}</span>
        <span>{{ row.duration }}</span>
      </span>
      <span class="stats-session__figure">
        <span class="stats-session__figure-label">{{ t('practice.common.labels.accuracy') }}</span>
        <span>{{ row.accuracy }}</span>
      </span>
    </span>
    <span class="stats-session__action">
      <button
        v-if="row.resumable"
        type="button"
        class="stats-session__resume"
        :aria-label="t('practice.stats.recent.resume', { title: row.title })"
        @click="emit('open')"
      >
        <span>{{ t('practice.common.actions.continue') }}</span>
        <i class="pi pi-arrow-right" aria-hidden="true" />
      </button>
    </span>
  </div>
</template>

<style scoped>
/* Columns come from the list (`grid-template-columns: subgrid`): text | figures | action. */
.stats-session {
  position: relative;
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  row-gap: 0.4rem;
  padding: 0.7rem 1rem;
  color: rgb(var(--ui-ink));
  transition: background-color 150ms ease;
}

.stats-session--resumable:hover {
  background: var(--white-opacity-5);
}

.stats-session__main {
  display: flex;
  grid-column: 1;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.stats-session__title {
  overflow: hidden;
  font-size: 0.9rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stats-session__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.15rem 0.75rem;
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.stats-session__figures {
  display: flex;
  grid-column: 2;
  justify-content: flex-end;
  gap: 1rem;
  margin-left: 1.25rem;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.stats-session__action {
  display: flex;
  grid-column: 3;
  justify-content: flex-end;
}

.stats-session__figure {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  min-width: 3.5rem;
}

.stats-session__figure-label {
  color: var(--ui-muted);
  font-size: 0.72rem;
}

.stats-session__resume {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  margin-left: 1rem;
  padding: 0.3rem 0.7rem;
  border: 0;
  border-radius: 999px;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: rgb(var(--ui-ink));
  font: inherit;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

/* The hit area of the button covers the whole row. */
.stats-session__resume::after {
  position: absolute;
  inset: 0;
  content: '';
}

/* Closer than the global 4px offset, so the list's rounded border never clips the ring. */
.stats-session__resume:focus-visible {
  outline-offset: 2px;
}

.stats-session__resume .pi {
  color: var(--ui-accent);
  font-size: 0.7rem;
}

/* Narrow lists: the text takes the first line, figures and action share the second one. */
@container stats-recent (max-width: 30rem) {
  .stats-session__main {
    grid-column: 1 / -1;
  }

  .stats-session__figures {
    grid-row: 2;
    grid-column: 1 / 3;
    justify-content: flex-start;
    margin-left: 0;
  }

  .stats-session__action {
    grid-row: 2;
  }
}

@media (prefers-reduced-motion: reduce) {
  .stats-session {
    transition: none;
  }
}
</style>
