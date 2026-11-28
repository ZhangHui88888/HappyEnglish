<script setup lang="ts">
/**
 * The end of a word session (SPEC 6.9): totals, accuracy, active time, the wrong words with
 * what was typed, the skipped and the known words; practise the wrong words again, go on to the
 * next chapter, or go back.
 */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { WordSessionSummary } from 'src/services/practice/sessions/word-session-progress';
import WordSummaryList from './WordSummaryList.vue';

const props = defineProps<{
  summary: WordSessionSummary;
  elapsedMs: number;
  skippedMastered: number;
  skippedWithoutDefinition: number;
  /** A next chapter exists (chapter sessions). */
  hasNextChapter: boolean;
  backLabel: string;
  busy: boolean;
  /** Why starting the follow-up session failed. */
  message: string;
  /** Answers not saved yet (or refused by the server); `''` when everything was saved. */
  saveNotice: string;
}>();
const emit = defineEmits<{ again: []; nextChapter: []; back: [] }>();

const { t } = useI18n();
const titleId = useId();

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;

function duration(ms: number): string {
  return ms < MS_PER_MINUTE
    ? t('practice.common.units.seconds', { count: Math.round(ms / MS_PER_SECOND) })
    : t('practice.common.units.minutes', { count: Math.round(ms / MS_PER_MINUTE) });
}

const stats = computed(() => {
  const { summary } = props;
  const accuracy =
    summary.accuracy === null
      ? t('practice.session.summary.noAccuracy')
      : t('practice.common.units.percent', { count: Math.round(summary.accuracy * 100) });
  return [
    { id: 'total', label: t('practice.session.summary.words'), value: String(summary.total) },
    { id: 'correct', label: t('practice.common.labels.correct'), value: String(summary.correct) },
    { id: 'wrong', label: t('practice.common.labels.wrong'), value: String(summary.wrong) },
    { id: 'accuracy', label: t('practice.common.labels.accuracy'), value: accuracy },
    { id: 'time', label: t('practice.common.labels.time'), value: duration(props.elapsedMs) },
  ];
});

const notes = computed(() => {
  const { skippedMastered, skippedWithoutDefinition } = props;
  const mastered = t('practice.session.summary.skippedMastered', { count: skippedMastered });
  const undefinedWords = t('practice.session.summary.skippedUnplayable', {
    count: skippedWithoutDefinition,
  });
  return [
    skippedMastered > 0 ? mastered : '',
    skippedWithoutDefinition > 0 ? undefinedWords : '',
  ].filter((note) => note !== '');
});

const lists = computed(() => {
  const { summary } = props;
  const plain = (word: (typeof summary.skippedWords)[number]) => ({ word, detail: '' });
  const typed = (answers: readonly string[]): string =>
    answers.length > 0 ? t('practice.session.summary.typed', { answers: answers.join(', ') }) : '';
  return [
    {
      id: 'wrong',
      title: t('practice.session.summary.wrongWords'),
      items: summary.wrongWords.map(({ word, answers }) => ({ word, detail: typed(answers) })),
    },
    {
      id: 'skipped',
      title: t('practice.session.summary.skippedWords'),
      items: summary.skippedWords.map(plain),
    },
    {
      id: 'known',
      title: t('practice.session.summary.knownWords'),
      items: summary.knownWords.map(plain),
    },
  ].filter((list) => list.items.length > 0);
});
</script>

<template>
  <section class="word-session-summary" :aria-labelledby="titleId">
    <header class="word-session-summary__header">
      <i class="pi pi-flag word-session-summary__icon" aria-hidden="true" />
      <h2 :id="titleId" class="word-session-summary__title">
        {{ t('practice.session.summary.title') }}
      </h2>
    </header>
    <dl class="word-session-summary__stats">
      <div v-for="stat in stats" :key="stat.id" class="word-session-summary__stat">
        <dt>{{ stat.label }}</dt>
        <dd>{{ stat.value }}</dd>
      </div>
    </dl>
    <p v-for="note in notes" :key="note" class="word-session-summary__note">{{ note }}</p>
    <p v-if="saveNotice" class="word-session-summary__save" role="status">{{ saveNotice }}</p>
    <WordSummaryList v-for="list in lists" :key="list.id" :title="list.title" :items="list.items" />
    <p v-if="message" class="word-session-summary__error" role="alert">{{ message }}</p>
    <div class="word-session-summary__actions">
      <Button
        v-if="summary.wrong > 0"
        icon="pi pi-replay"
        :label="t('practice.session.summary.again', { count: summary.wrong })"
        :loading="busy"
        @click="emit('again')"
      />
      <Button
        v-if="hasNextChapter"
        icon="pi pi-arrow-right"
        icon-pos="right"
        :label="t('practice.session.summary.nextChapter')"
        :outlined="summary.wrong > 0"
        :disabled="busy"
        @click="emit('nextChapter')"
      />
      <Button
        severity="secondary"
        outlined
        :label="backLabel"
        :disabled="busy"
        @click="emit('back')"
      />
    </div>
  </section>
</template>

<style scoped>
.word-session-summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.1rem;
  width: min(100%, 40rem);
  margin: 0 auto;
  padding: 1.5rem 0 2rem;
}

.word-session-summary__header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.word-session-summary__icon {
  color: var(--ui-accent);
  font-size: 1.75rem;
}

.word-session-summary__title {
  margin: 0;
  font-size: 1.4rem;
}

.word-session-summary__stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr));
  gap: 0.6rem;
  width: 100%;
  margin: 0;
}

.word-session-summary__stat {
  padding: 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--ui-card);
  text-align: center;
}

.word-session-summary__stat dt {
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.word-session-summary__stat dd {
  margin: 0.2rem 0 0;
  font-size: 1.3rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.word-session-summary__note {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
}

.word-session-summary__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.9rem;
}

.word-session-summary__save {
  margin: 0;
  padding: 0.4rem 0.85rem;
  border-radius: 0.625rem;
  background: var(--color-warning-opacity-12);
  color: var(--color-warning-200);
  font-size: 0.875rem;
}

.word-session-summary__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem;
}
</style>
