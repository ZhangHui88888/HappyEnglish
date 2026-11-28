<script setup lang="ts">
/**
 * One kind of vocabulary test (listening or reading): what it measures, the latest estimate
 * and the button that starts a test. An unfinished test is resumed or started over instead
 * (a new test would leave it behind, unfinished for good).
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { practiceErrorKey } from 'src/services/practice-error';
import type { VocabTestCardModel } from './useVocabTestOverview';
import { useVocabTestFormat } from './useVocabTestFormat';

const props = defineProps<{ card: VocabTestCardModel }>();
const emit = defineEmits<{ start: []; resume: [testId: number]; restart: [] }>();

const { t } = useI18n();
const { kindLabel, words, day } = useVocabTestFormat();

const ICONS = { listening: 'pi pi-volume-up', reading: 'pi pi-book' } as const;

const titleId = computed(() => `vocab-test-kind-${props.card.kind}`);

const estimate = computed(() => {
  const latest = props.card.latest;
  if (!latest) return undefined;
  return {
    value: words(latest.estimatedSize ?? 0),
    date: t('practice.test.overview.testedOn', { date: day(latest.localDate) }),
  };
});

const resumeLine = computed(() => {
  const test = props.card.unfinished;
  if (!test) return undefined;
  return {
    id: test.id,
    started: t('practice.test.overview.unfinished', { date: day(test.localDate) }),
    answered:
      props.card.answered > 0
        ? t('practice.test.overview.answered', {
            count: props.card.answered,
            total: test.questionCount,
          })
        : '',
  };
});

const errorText = computed(() =>
  props.card.error === undefined || props.card.error === null
    ? ''
    : t(practiceErrorKey(props.card.error)),
);
</script>

<template>
  <article class="vocab-test-kind" :aria-labelledby="titleId">
    <header class="vocab-test-kind__header">
      <span class="vocab-test-kind__icon" aria-hidden="true"><i :class="ICONS[card.kind]" /></span>
      <div class="vocab-test-kind__heading">
        <h2 :id="titleId" class="vocab-test-kind__title">{{ kindLabel(card.kind) }}</h2>
        <p class="vocab-test-kind__hint">{{ t(`practice.test.kindHints.${card.kind}`) }}</p>
      </div>
    </header>
    <div class="vocab-test-kind__estimate">
      <span class="vocab-test-kind__label">{{ t('practice.test.overview.latest') }}</span>
      <template v-if="estimate">
        <strong class="vocab-test-kind__value">{{ estimate.value }}</strong>
        <span class="vocab-test-kind__date">{{ estimate.date }}</span>
      </template>
      <span v-else class="vocab-test-kind__none">{{ t('practice.test.overview.notTested') }}</span>
    </div>
    <p v-if="resumeLine" class="vocab-test-kind__unfinished">
      <span>{{ resumeLine.started }}</span>
      <span v-if="resumeLine.answered">{{ resumeLine.answered }}</span>
    </p>
    <div v-if="resumeLine" class="vocab-test-kind__actions">
      <Button
        icon="pi pi-play"
        :label="t('practice.test.overview.resume')"
        @click="emit('resume', resumeLine.id)"
      />
      <Button
        v-if="card.answered > 0"
        icon="pi pi-replay"
        :label="t('practice.common.actions.restart')"
        severity="secondary"
        outlined
        @click="emit('restart')"
      />
    </div>
    <div v-else class="vocab-test-kind__actions">
      <Button
        icon="pi pi-plus"
        :label="t('practice.test.overview.start')"
        :loading="card.starting"
        :disabled="card.starting"
        @click="emit('start')"
      />
    </div>
    <p v-if="errorText" class="vocab-test-kind__error" role="alert">{{ errorText }}</p>
  </article>
</template>

<style scoped>
.vocab-test-kind {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
}

.vocab-test-kind__header {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
}

.vocab-test-kind__icon {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 999px;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
  font-size: 1.1rem;
}

.vocab-test-kind__heading {
  min-width: 0;
}

.vocab-test-kind__title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 650;
  line-height: 1.35;
}

.vocab-test-kind__hint {
  margin: 0.2rem 0 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.5;
}

.vocab-test-kind__estimate {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.vocab-test-kind__label,
.vocab-test-kind__date,
.vocab-test-kind__none {
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.vocab-test-kind__value {
  font-size: 1.6rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
}

.vocab-test-kind__none {
  font-size: 0.95rem;
}

.vocab-test-kind__unfinished {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  margin: 0;
  padding: 0.5rem 0.75rem;
  border-radius: 0.6rem;
  background: var(--white-opacity-4);
  color: var(--ui-muted);
  font-size: 0.82rem;
  line-height: 1.5;
}

.vocab-test-kind__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: auto;
}

.vocab-test-kind__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.82rem;
  line-height: 1.5;
}
</style>
