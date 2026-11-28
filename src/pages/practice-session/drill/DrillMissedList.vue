<script setup lang="ts">
/** Wrong and skipped items of a run: the written answer, what was said, what was typed. */
import { useI18n } from 'vue-i18n';
import PracticeSpeakButton from 'src/components/practice/PracticeSpeakButton.vue';
import type { DrillResult } from 'src/services/practice/drills/drill-session';

defineProps<{ results: readonly DrillResult[] }>();

const { t } = useI18n();

function givenAnswer(result: DrillResult): string {
  if (result.outcome === 'skipped') return t('practice.drills.session.skipped');
  return result.input || t('practice.drills.session.noAnswer');
}
</script>

<template>
  <ol class="drill-missed">
    <li v-for="(result, position) in results" :key="position" class="drill-missed__row">
      <div class="drill-missed__main">
        <span class="drill-missed__answer" lang="en">{{ result.item.answer }}</span>
        <q class="drill-missed__spoken" lang="en">{{ result.item.spoken }}</q>
        <span class="drill-missed__given">
          <span class="drill-missed__label">{{ t('practice.common.labels.yourAnswer') }}</span>
          {{ givenAnswer(result) }}
        </span>
      </div>
      <PracticeSpeakButton :text="result.item.spoken" />
    </li>
  </ol>
</template>

<style scoped>
.drill-missed {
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

.drill-missed__row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.65rem 0.9rem;
}

.drill-missed__row + .drill-missed__row {
  border-top: 1px solid var(--ui-border);
}

.drill-missed__main {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.drill-missed__answer {
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.drill-missed__spoken {
  color: var(--ui-muted);
  font-size: 0.85rem;
  font-style: italic;
  overflow-wrap: anywhere;
}

.drill-missed__given {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.4rem;
  color: var(--color-danger);
  font-size: 0.82rem;
  overflow-wrap: anywhere;
}

.drill-missed__label {
  color: var(--ui-muted);
}
</style>
