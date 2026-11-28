<script setup lang="ts">
/** The current review numbers, plus the next due date when nothing is due now. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ReviewSummary } from 'src/models/practice';

const props = defineProps<{ summary: ReviewSummary }>();

const { t, locale } = useI18n();

type CountField = 'inReview' | 'dueNow' | 'reviewedToday' | 'remainingToday';
const COUNT_FIELDS: readonly CountField[] = [
  'inReview',
  'dueNow',
  'reviewedToday',
  'remainingToday',
];

/** `YYYY-MM-DD` parses as UTC midnight, so it is formatted in UTC to keep the calendar day. */
const formatDay = (date: string): string =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(date),
  );

const items = computed(() => {
  const count = new Intl.NumberFormat(locale.value);
  const counts = COUNT_FIELDS.map((field) => ({
    key: field,
    label: t(`practice.settings.review.${field}`),
    value: count.format(props.summary[field]),
  }));
  const next = props.summary.nextDueDate;
  if (!next) return counts;
  return [
    ...counts,
    { key: 'nextDue', label: t('practice.settings.review.nextDue'), value: formatDay(next) },
  ];
});
</script>

<template>
  <dl class="settings-review-summary">
    <div v-for="item in items" :key="item.key" class="settings-review-summary__item">
      <dt class="settings-review-summary__label">{{ item.label }}</dt>
      <dd class="settings-review-summary__value">{{ item.value }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.settings-review-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
  gap: 0.5rem;
  margin: 0;
}

.settings-review-summary__item {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.6rem;
  background: var(--ui-card);
}

.settings-review-summary__label {
  color: var(--ui-muted);
  font-size: 0.75rem;
}

.settings-review-summary__value {
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 1.15rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
</style>
