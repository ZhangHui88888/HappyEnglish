<script setup lang="ts">
/**
 * Report of a listening run (SPEC 6.12), at the end or opened from the toolbar: sentences per
 * rating, the average dictation accuracy, the fuzzy / lost / imperfect sentences, and the ways
 * on (continue, practise these again, back to the listening page).
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { ListeningRun } from './listening-run';
import { summarizeSentences, toPercent } from './listening-sentences';
import ListeningReviewList from './ListeningReviewList.vue';

const props = defineProps<{ run: ListeningRun }>();

const emit = defineEmits<{ again: []; back: [] }>();

const { t } = useI18n();
const { core, finished } = props.run;
const { status } = props.run.activity;

const summary = computed(() => summarizeSentences(core.sentences.value));
const hasReview = computed(() => summary.value.review.length > 0);

const tiles = computed(() => [
  {
    key: 'understood',
    label: t('practice.common.ratings.understood'),
    value: summary.value.understood,
  },
  { key: 'fuzzy', label: t('practice.common.ratings.fuzzy'), value: summary.value.fuzzy },
  { key: 'lost', label: t('practice.common.ratings.lost'), value: summary.value.lost },
  {
    key: 'unrated',
    label: t('practice.listeningSession.report.unrated'),
    value: summary.value.unrated,
  },
]);

const accuracy = computed(() => {
  const average = summary.value.averageAccuracy;
  return average === undefined
    ? t('practice.listeningSession.report.noDictation')
    : t('practice.common.units.percent', { count: toPercent(average) });
});

const retrySave = (): void => void props.run.activity.store(true);
</script>

<template>
  <section class="listening-report">
    <header>
      <h2 class="listening-report__title">{{ t('practice.listeningSession.report.title') }}</h2>
      <p v-if="finished" class="listening-report__lead">
        {{ t('practice.listeningSession.report.finished') }}
      </p>
    </header>
    <dl class="listening-report__tiles">
      <div
        v-for="tile in tiles"
        :key="tile.key"
        class="listening-report__tile"
        :class="`listening-report__tile--${tile.key}`"
      >
        <dt>{{ tile.label }}</dt>
        <dd>{{ tile.value }}</dd>
      </div>
      <div class="listening-report__tile listening-report__tile--accuracy">
        <dt>{{ t('practice.listeningSession.report.averageAccuracy') }}</dt>
        <dd>{{ accuracy }}</dd>
      </div>
    </dl>
    <p v-if="status === 'failed'" class="listening-report__warning" role="alert">
      <span>{{ t('practice.listeningSession.report.saveFailed') }}</span>
      <Button size="small" text :label="t('practice.common.actions.retry')" @click="retrySave" />
    </p>
    <h3 class="listening-report__subtitle">
      {{ t('practice.listeningSession.report.reviewTitle') }}
    </h3>
    <ListeningReviewList v-if="hasReview" :sentences="summary.review" />
    <p v-else class="listening-report__empty">
      {{ t('practice.listeningSession.report.reviewEmpty') }}
    </p>
    <div class="listening-report__actions">
      <Button
        v-if="!finished"
        icon="pi pi-play"
        :label="t('practice.common.actions.continue')"
        @click="run.closeReport()"
      />
      <Button
        icon="pi pi-replay"
        :label="t('practice.listeningSession.report.practiceAgain')"
        :disabled="!hasReview"
        :outlined="!finished"
        @click="emit('again')"
      />
      <Button
        icon="pi pi-arrow-left"
        severity="secondary"
        text
        :label="t('practice.listeningSession.backToListening')"
        @click="emit('back')"
      />
    </div>
  </section>
</template>

<style scoped>
.listening-report {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding-bottom: 1.5rem;
}

.listening-report__title {
  margin: 0;
  font-size: 1.3rem;
}

.listening-report__lead {
  margin: 0.25rem 0 0;
  color: var(--ui-muted);
}

.listening-report__tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
  gap: 0.6rem;
  margin: 0;
}

.listening-report__tile {
  --tile-color: rgb(var(--ui-ink));

  padding: 0.75rem 0.85rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-card);
}

.listening-report__tile--understood {
  --tile-color: var(--color-success);
}

.listening-report__tile--fuzzy {
  --tile-color: var(--color-warning-200);
}

.listening-report__tile--lost {
  --tile-color: var(--color-danger);
}

.listening-report__tile--accuracy {
  --tile-color: var(--ui-accent);
}

.listening-report__tile dt {
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.listening-report__tile dd {
  margin: 0.2rem 0 0;
  color: var(--tile-color);
  font-size: 1.35rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.listening-report__warning {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0.5rem 0.75rem;
  border-radius: 10px;
  background: var(--color-warning-opacity-12);
  font-size: 0.88rem;
}

.listening-report__subtitle {
  margin: 0.5rem 0 0;
  font-size: 1rem;
}

.listening-report__empty {
  margin: 0;
  color: var(--ui-muted);
}

.listening-report__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
