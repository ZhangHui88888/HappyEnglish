<script setup lang="ts">
/**
 * Every practice area as a tile. The mistake book, saved words and mastery list show their
 * sizes from the hub's statistics; until those are loaded (or when they failed) the tiles show
 * no number rather than a misleading zero.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { StatsOverview } from 'src/models/practice';
import { useStatsFormat } from '../stats/useStatsFormat';
import HubCard from './HubCard.vue';
import HubEntryTile from './HubEntryTile.vue';
import {
  HUB_ENTRIES,
  SENTENCE_MISTAKES_PATH,
  type HubEntryKey,
  type HubLink,
  type HubTile,
} from './hub-entries';

type Counts = StatsOverview['counts'];

const props = defineProps<{ counts?: Counts | undefined }>();

const { t } = useI18n();
const { sectionLabel } = usePracticeLabels();
const format = useStatsFormat();

/** The formatted figure is shown; the number itself picks the plural case. */
const words = (count: number): string =>
  t('practice.common.units.words', { count: format.count(count) }, count);
const level = (label: string, count: number): string =>
  t('practice.hub.entries.levelCount', { label, count: format.count(count) });

/** The figures a tile shows; the mastery list has one per level. */
function countTexts(key: HubEntryKey, counts: Counts): string[] {
  if (key === 'mistakes') return [words(counts.errors)];
  if (key === 'favorites') return [words(counts.favorites)];
  if (key !== 'mastery') return [];
  return [
    level(t('practice.common.mastery.mastered'), counts.mastered),
    level(t('practice.common.mastery.familiar'), counts.familiar),
  ];
}

const sentencesLink = computed<HubLink>(() => ({
  to: SENTENCE_MISTAKES_PATH,
  label: props.counts
    ? t('practice.hub.entries.sentencesCount', { count: format.count(props.counts.sentenceErrors) })
    : t('practice.hub.entries.sentences'),
}));

const tiles = computed<HubTile[]>(() =>
  HUB_ENTRIES.map((entry) => ({
    ...entry,
    label: sectionLabel(entry.section),
    description: t(`practice.hub.entries.${entry.key}`),
    counts: props.counts ? countTexts(entry.key, props.counts) : [],
    extra: entry.key === 'mistakes' ? sentencesLink.value : undefined,
  })),
);
</script>

<template>
  <HubCard :title="t('practice.hub.entries.title')" icon="pi pi-th-large">
    <div class="hub-entries-frame">
      <ul class="hub-entries">
        <HubEntryTile v-for="tile in tiles" :key="tile.key" :tile="tile" />
      </ul>
    </div>
  </HubCard>
</template>

<style scoped>
/* Twelve tiles fill 2, 3, 4 or 6 columns evenly; the steps follow the card's own width. */
.hub-entries-frame {
  container-type: inline-size;
}

.hub-entries {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

@container (min-width: 34rem) {
  .hub-entries {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@container (min-width: 46rem) {
  .hub-entries {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@container (min-width: 62rem) {
  .hub-entries {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}
</style>
