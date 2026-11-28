<script setup lang="ts">
/** How the generated plan will look: days, chapters per day, chapter range, last day. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PlanPreview } from 'src/services/practice/plan/plan-generator';
import { formatLocalDate } from 'src/services/practice/plan/plan-format';

const props = defineProps<{ preview?: PlanPreview | undefined; nothingLeft: boolean }>();

const { t, locale } = useI18n();

const items = computed(() => {
  const preview = props.preview;
  if (!preview) return [];
  const { firstPosition: first, lastPosition: last } = preview;
  return [
    { key: 'days', label: t('practice.plan.generator.previewDays'), value: preview.days },
    {
      key: 'perDay',
      label: t('practice.plan.generator.paces.chapters'),
      value: preview.chaptersPerDay,
    },
    {
      key: 'chapters',
      label: t('practice.plan.generator.previewChapters'),
      value: first === last ? String(first) : `${first}–${last}`,
    },
    {
      key: 'lastDay',
      label: t('practice.plan.generator.previewLastDay'),
      value: formatLocalDate(preview.lastDate, locale.value, { dateStyle: 'medium' }),
    },
  ];
});
</script>

<template>
  <section
    v-if="items.length > 0"
    class="plan-generator-preview"
    :aria-label="t('practice.plan.generator.previewTitle')"
    aria-live="polite"
  >
    <dl class="plan-generator-preview__list">
      <div v-for="item in items" :key="item.key" class="plan-generator-preview__item">
        <dt>{{ item.label }}</dt>
        <dd>{{ item.value }}</dd>
      </div>
    </dl>
  </section>
  <p v-else-if="nothingLeft" class="plan-generator-preview__empty" role="status">
    {{ t('practice.plan.generator.allPractised') }}
  </p>
</template>

<style scoped>
.plan-generator-preview {
  padding: 0.75rem 0.9rem;
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background: var(--white-opacity-4);
}

.plan-generator-preview__list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
  gap: 0.6rem 1rem;
  margin: 0;
}

.plan-generator-preview__item dt {
  color: var(--ui-muted);
  font-size: 0.75rem;
}

.plan-generator-preview__item dd {
  margin: 0.15rem 0 0;
  color: rgb(var(--ui-ink));
  font-size: 1rem;
  font-weight: 600;
}

.plan-generator-preview__empty {
  margin: 0;
  padding: 0.75rem 0.9rem;
  border-radius: 10px;
  background: var(--color-warning-opacity-12);
  color: var(--color-warning-200);
  font-size: 0.85rem;
}
</style>
