<script setup lang="ts">
/**
 * Review summary with a start button (statistics view, study hub). It loads itself with the
 * daily limit of the practice preferences. "Nothing due" and "daily limit reached" are two
 * different disabled states; a start the server refuses is explained inline, never in a toast.
 */
import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import {
  reviewCardState,
  type ReviewCardStatus,
} from 'src/pages/practice-page/stats/review-card-state';
import { useStatsFormat } from 'src/pages/practice-page/stats/useStatsFormat';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { practiceErrorKey } from 'src/services/practice-error';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

/** Start refusals that mean the summary on screen is out of date. */
const STALE_SUMMARY_CODES: readonly string[] = ['no_words_available', 'review_limit_reached'];

const STATUS_ICONS: Record<ReviewCardStatus, string> = {
  ready: 'pi pi-play-circle',
  limitReached: 'pi pi-flag',
  nothingDue: 'pi pi-check-circle',
  noneInReview: 'pi pi-info-circle',
};

const { t } = useI18n();
const format = useStatsFormat();
const store = usePracticePreferencesStore();
const { startWordSession } = usePracticeNavigation();
const titleId = useId();
const statusId = useId();

const dailyLimit = computed(() => store.preferences.review.dailyLimit);
const { data, loading, error, reload } = useAsyncResource(() =>
  PracticeApi.getReviewSummary({ dailyLimit: dailyLimit.value }),
);
watch(dailyLimit, () => void reload());

const card = computed(() => (data.value ? reviewCardState(data.value) : undefined));
const starting = ref(false);
const startError = ref<unknown>();

const figures = computed(() => {
  const summary = data.value;
  if (!summary) return [];
  return [
    { key: 'dueNow', label: t('practice.review.dueNow'), value: summary.dueNow },
    { key: 'remaining', label: t('practice.review.remainingToday'), value: summary.remainingToday },
    { key: 'inReview', label: t('practice.review.inReview'), value: summary.inReview },
  ];
});

const startLabel = computed(() => {
  const size = card.value?.sessionSize ?? 0;
  return size > 0
    ? t('practice.review.startCount', { count: format.count(size) })
    : t('practice.review.start');
});

const statusText = computed(() => {
  const summary = data.value;
  switch (card.value?.status) {
    case 'limitReached':
      return t('practice.review.limitReached', {
        count: format.count(summary?.reviewedToday ?? 0),
      });
    case 'nothingDue':
      return summary?.nextDueDate
        ? t('practice.review.nothingDueNext', { date: format.dueDay(summary.nextDueDate) })
        : t('practice.review.nothingDue');
    case 'noneInReview':
      return t('practice.review.noneInReview');
    default:
      return '';
  }
});

async function start(size: number): Promise<void> {
  starting.value = true;
  startError.value = undefined;
  try {
    await startWordSession({ kind: 'review', limit: size });
  } catch (cause) {
    startError.value = cause ?? new Error('The review could not be started');
    if (cause instanceof ApiError && STALE_SUMMARY_CODES.includes(cause.code)) void reload();
  } finally {
    starting.value = false;
  }
}

function onStart(): void {
  const size = card.value?.sessionSize ?? 0;
  if (size > 0 && !starting.value) void start(size);
}
</script>

<template>
  <section class="practice-review-card" :aria-labelledby="titleId">
    <header class="practice-review-card__header">
      <span class="practice-review-card__badge" aria-hidden="true">
        <i class="pi pi-replay" />
      </span>
      <div class="practice-review-card__heading">
        <h2 :id="titleId" class="practice-review-card__title">{{ t('practice.review.title') }}</h2>
        <p class="practice-review-card__limit">
          {{ t('practice.review.dailyLimit', { count: format.count(dailyLimit) }) }}
        </p>
      </div>
    </header>
    <PracticeAsyncState :loading="loading && !data" :error="error" @retry="reload">
      <div v-if="card" class="practice-review-card__body">
        <dl class="practice-review-card__figures">
          <div v-for="figure in figures" :key="figure.key" class="practice-review-card__figure">
            <dt class="practice-review-card__figure-label">{{ figure.label }}</dt>
            <dd class="practice-review-card__figure-value">{{ format.count(figure.value) }}</dd>
          </div>
        </dl>
        <div class="practice-review-card__action">
          <Button
            icon="pi pi-play"
            :label="startLabel"
            :disabled="card.sessionSize === 0"
            :loading="starting"
            :aria-describedby="statusText ? statusId : undefined"
            @click="onStart"
          />
          <p
            v-if="statusText"
            :id="statusId"
            class="practice-review-card__status"
            :class="`practice-review-card__status--${card.status}`"
          >
            <i :class="STATUS_ICONS[card.status]" aria-hidden="true" />
            <span>{{ statusText }}</span>
          </p>
        </div>
        <p v-if="startError" class="practice-review-card__error" role="alert">
          <i class="pi pi-exclamation-circle" aria-hidden="true" />
          <span>{{ t(practiceErrorKey(startError)) }}</span>
        </p>
      </div>
    </PracticeAsyncState>
  </section>
</template>

<style scoped>
.practice-review-card {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 1.1rem 1.25rem 1.2rem;
  border: 1px solid var(--ui-border);
  border-radius: 16px;
  background: var(--ui-card);
  box-shadow: var(--ui-shadow);
  color: rgb(var(--ui-ink));
}

.practice-review-card__header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.practice-review-card__badge {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 2.3rem;
  height: 2.3rem;
  border-radius: 12px;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
}

.practice-review-card__heading {
  min-width: 0;
}

.practice-review-card__title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.35;
}

.practice-review-card__limit {
  margin: 0.1rem 0 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.practice-review-card__body {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}

.practice-review-card__figures {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
  margin: 0;
}

.practice-review-card__figure {
  min-width: 0;
  padding: 0.6rem 0.75rem;
  border-radius: 12px;
  background: var(--white-opacity-4);
}

.practice-review-card__figure-label {
  color: var(--ui-muted);
  font-size: 0.78rem;
  line-height: 1.3;
}

.practice-review-card__figure-value {
  margin: 0.2rem 0 0;
  font-size: 1.55rem;
  font-weight: 650;
  line-height: 1.15;
}

.practice-review-card__action {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1rem;
}

.practice-review-card__status {
  display: flex;
  flex: 1 1 14rem;
  align-items: baseline;
  gap: 0.45rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.45;
}

.practice-review-card__status--limitReached .pi {
  color: var(--color-warning-200);
}

.practice-review-card__status--nothingDue .pi {
  color: var(--color-success);
}

.practice-review-card__error {
  display: flex;
  align-items: baseline;
  gap: 0.45rem;
  margin: 0;
  padding: 0.55rem 0.75rem;
  border-radius: 10px;
  background: var(--color-danger-opacity-15);
  color: var(--color-danger);
  font-size: 0.85rem;
  line-height: 1.45;
}

@media (max-width: 420px) {
  .practice-review-card {
    padding: 0.95rem 1rem 1rem;
  }

  .practice-review-card__figure {
    padding: 0.55rem 0.6rem;
  }

  .practice-review-card__figure-value {
    font-size: 1.3rem;
  }
}
</style>
