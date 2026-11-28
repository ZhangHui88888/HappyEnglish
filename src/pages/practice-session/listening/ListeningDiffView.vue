<script setup lang="ts">
/**
 * Word diff of a dictated sentence (SPEC 6.12): matched, wrong (typed word with the expected
 * one), missing, extra and given (names, numbers, titles — never scored) tokens, the accuracy,
 * and "count it as right" for an imperfect answer.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { DiffStatus, DiffToken, SentenceDiff } from 'src/models/practice-listening';
import { toPercent } from './listening-sentences';

const props = defineProps<{ diff: SentenceDiff; accepted: boolean; busy: boolean }>();

const emit = defineEmits<{ accept: [] }>();

const STATUS_ORDER: readonly DiffStatus[] = ['match', 'wrong', 'missing', 'extra', 'given'];

const { t } = useI18n();

const statusLabel = (status: DiffStatus): string =>
  t(`practice.listeningSession.dictation.status.${status}`);

/** What a screen reader hears after a token that is not a plain match. */
function spokenStatus(token: DiffToken): string {
  if (token.status === 'wrong' && token.expected) {
    return t('practice.listeningSession.dictation.expected', { word: token.expected });
  }
  return statusLabel(token.status);
}

const accuracy = computed(() =>
  t('practice.common.units.percent', { count: toPercent(props.diff.accuracy) }),
);
const score = computed(() =>
  t('practice.listeningSession.dictation.score', {
    matched: props.diff.matched,
    total: props.diff.total,
  }),
);
const canAccept = computed(() => props.diff.accuracy < 1 && !props.accepted);
const legend = computed(() =>
  STATUS_ORDER.filter((status) => props.diff.tokens.some((token) => token.status === status)),
);
</script>

<template>
  <div class="listening-diff">
    <p class="listening-diff__tokens" lang="en">
      <span
        v-for="(token, index) in diff.tokens"
        :key="index"
        class="listening-diff__token"
        :class="`listening-diff__token--${token.status}`"
      >
        <span class="listening-diff__text">{{ token.text }}</span>
        <span v-if="token.expected" class="listening-diff__expected" aria-hidden="true">
          {{ token.expected }}
        </span>
        <span v-if="token.status !== 'match'" class="sr-only">({{ spokenStatus(token) }})</span>
      </span>
    </p>
    <div class="listening-diff__score">
      <span class="listening-diff__accuracy">
        <span>{{ t('practice.common.labels.accuracy') }}</span>
        <strong>{{ accuracy }}</strong>
      </span>
      <span class="listening-diff__count">{{ score }}</span>
      <Button
        v-if="canAccept"
        size="small"
        severity="secondary"
        outlined
        icon="pi pi-check"
        :label="t('practice.listeningSession.dictation.accept')"
        :disabled="busy"
        @click="emit('accept')"
      />
      <span v-else-if="accepted" class="listening-diff__accepted" role="status">
        <i class="pi pi-check-circle" aria-hidden="true" />
        {{ t('practice.listeningSession.dictation.accepted') }}
      </span>
    </div>
    <ul class="listening-diff__legend">
      <li
        v-for="status in legend"
        :key="status"
        class="listening-diff__token"
        :class="`listening-diff__token--${status}`"
      >
        {{ statusLabel(status) }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.listening-diff {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem 1.1rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-panel);
}

.listening-diff__tokens {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.5rem;
  margin: 0;
  font-size: 1.15rem;
  line-height: 1.6;
}

.listening-diff__token {
  display: inline-flex;
  align-items: baseline;
  gap: 0.25rem;
  padding: 0 0.3rem;
  border-radius: 6px;
}

.listening-diff__token--match {
  color: var(--color-success);
}

.listening-diff__token--wrong {
  background: var(--color-danger-opacity-15);
}

.listening-diff__token--wrong .listening-diff__text,
.listening-diff__token--extra {
  color: var(--color-danger);
  text-decoration: line-through;
}

.listening-diff__expected {
  color: var(--color-success);
  font-size: 0.85em;
}

.listening-diff__token--missing {
  border: 1px dashed var(--color-warning-200);
  background: var(--color-warning-opacity-12);
}

.listening-diff__token--given {
  color: var(--ui-muted);
  font-style: italic;
}

.listening-diff__score {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  font-size: 0.9rem;
}

.listening-diff__accuracy {
  display: inline-flex;
  align-items: baseline;
  gap: 0.4rem;
}

.listening-diff__accuracy strong {
  font-size: 1.2rem;
}

.listening-diff__count {
  color: var(--ui-muted);
}

.listening-diff__accepted {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: var(--color-success);
}

.listening-diff__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.75rem;
}
</style>
