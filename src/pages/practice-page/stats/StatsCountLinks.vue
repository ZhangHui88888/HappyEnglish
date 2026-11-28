<script setup lang="ts">
/**
 * Counters of the learner's word lists; each one opens the view of the list it counts. Review
 * counters lead to the study hub, whose review card starts the review.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import type { PracticeView } from 'src/constants/practice';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { StatsOverview } from 'src/models/practice';
import { useStatsFormat } from './useStatsFormat';

interface CountLink {
  key: keyof StatsOverview['counts'];
  label: string;
  view: PracticeView | 'hub';
  query?: Record<string, string>;
}

const props = defineProps<{ counts: StatsOverview['counts'] }>();

const { t } = useI18n();
const { sectionLabel } = usePracticeLabels();
const { openView } = usePracticeNavigation();
const format = useStatsFormat();

const targets = computed<CountLink[]>(() => [
  { key: 'errors', label: sectionLabel('mistakes'), view: 'mistakes' },
  {
    key: 'sentenceErrors',
    label: t('practice.stats.counts.sentenceErrors'),
    view: 'mistakes',
    query: { tab: 'sentences' },
  },
  { key: 'favorites', label: sectionLabel('favorites'), view: 'favorites' },
  {
    key: 'mastered',
    label: t('practice.common.mastery.mastered'),
    view: 'mastery',
    query: { level: 'mastered' },
  },
  {
    key: 'familiar',
    label: t('practice.common.mastery.familiar'),
    view: 'mastery',
    query: { level: 'familiar' },
  },
  { key: 'inReview', label: t('practice.review.inReview'), view: 'hub' },
  { key: 'dueNow', label: t('practice.review.dueNow'), view: 'hub' },
]);

/** The number shown big, and a spoken name that keeps label and number apart. */
const links = computed(() =>
  targets.value.map((link) => {
    const value = format.count(props.counts[link.key]);
    return {
      ...link,
      value,
      name: t('practice.stats.counts.item', { label: link.label, count: value }),
    };
  }),
);

function open(link: CountLink): void {
  openView(link.view, link.query);
}
</script>

<template>
  <section class="stats-counts">
    <PracticeSectionHeader
      :title="t('practice.stats.counts.title')"
      :subtitle="t('practice.stats.counts.subtitle')"
    />
    <ul class="stats-counts__grid">
      <li v-for="link in links" :key="link.key">
        <button
          type="button"
          class="stats-counts__link"
          :data-count="link.key"
          :aria-label="link.name"
          @click="open(link)"
        >
          <span class="stats-counts__value">{{ link.value }}</span>
          <span class="stats-counts__label">{{ link.label }}</span>
          <i class="pi pi-angle-right stats-counts__chevron" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.stats-counts {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.stats-counts__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(8.75rem, 1fr));
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.stats-counts__link {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.2rem;
  width: 100%;
  height: 100%;
  padding: 0.7rem 2rem 0.75rem 0.9rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--white-opacity-3);
  color: rgb(var(--ui-ink));
  font: inherit;
  text-align: start;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    border-color 150ms ease;
}

.stats-counts__link:hover {
  border-color: var(--ui-accent);
  background: var(--white-opacity-8);
}

.stats-counts__value {
  font-size: 1.3rem;
  font-weight: 650;
  line-height: 1.15;
}

.stats-counts__label {
  color: var(--ui-muted);
  font-size: 0.8rem;
  line-height: 1.3;
}

.stats-counts__chevron {
  position: absolute;
  top: 50%;
  right: 0.75rem;
  color: var(--ui-muted);
  font-size: 0.75rem;
  transform: translateY(-50%);
}

@media (prefers-reduced-motion: reduce) {
  .stats-counts__link {
    transition: none;
  }
}
</style>
