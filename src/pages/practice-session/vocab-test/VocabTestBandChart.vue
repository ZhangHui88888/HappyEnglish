<script setup lang="ts">
/**
 * Bar chart (plain SVG) of the share of known words in each frequency band, most frequent
 * band on the left. The bars stretch with the width; labels are HTML so they stay readable,
 * and a visually hidden list gives screen readers the numbers of every band.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { VocabTestBand } from 'src/models/practice-plan';
import { bandRanks } from 'src/pages/practice-page/vocab-test/vocab-test-scale';
import { useVocabTestFormat } from 'src/pages/practice-page/vocab-test/useVocabTestFormat';

const props = defineProps<{ bands: readonly VocabTestBand[] }>();

const { t } = useI18n();
const { count, percent } = useVocabTestFormat();

/** Plot units: each band is 1 wide, the plot is 100 high (= every word known). */
const BAR_WIDTH = 0.64;
const LEVELS = [1, 0.5, 0];

const sorted = computed(() => [...props.bands].sort((left, right) => left.band - right.band));

const bars = computed(() =>
  sorted.value.map((band, index) => {
    const share = band.asked > 0 ? band.correct / band.asked : 0;
    const { from, to } = bandRanks(band.band);
    return {
      band: band.band,
      x: index + (1 - BAR_WIDTH) / 2,
      y: 100 - share * 100,
      height: share * 100,
      label: t('practice.test.result.band', {
        from: count(from),
        to: count(to),
        correct: band.correct,
        asked: band.asked,
      }),
    };
  }),
);

const width = computed(() => Math.max(sorted.value.length, 1));
const viewBox = computed(() => `0 0 ${String(width.value)} 100`);

const levels = computed(() =>
  LEVELS.map((share) => ({
    share,
    y: 100 - share * 100,
    label: percent(share),
    style: { top: `${String(100 - share * 100)}%` },
  })),
);

const ranks = computed(() => {
  const first = sorted.value[0];
  const last = sorted.value.at(-1);
  return first && last ? [count(bandRanks(first.band).from), count(bandRanks(last.band).to)] : [];
});
</script>

<template>
  <figure class="vocab-test-chart">
    <figcaption class="vocab-test-chart__title">
      {{ t('practice.test.result.chartTitle') }}
    </figcaption>
    <div class="vocab-test-chart__frame">
      <div class="vocab-test-chart__levels" aria-hidden="true">
        <span v-for="level in levels" :key="level.share" :style="level.style">
          {{ level.label }}
        </span>
      </div>
      <svg
        class="vocab-test-chart__plot"
        :viewBox="viewBox"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <line
          v-for="level in levels"
          :key="level.share"
          class="vocab-test-chart__grid"
          x1="0"
          :x2="width"
          :y1="level.y"
          :y2="level.y"
          vector-effect="non-scaling-stroke"
        />
        <g v-for="bar in bars" :key="bar.band">
          <title>{{ bar.label }}</title>
          <rect class="vocab-test-chart__track" :x="bar.x" y="0" :width="BAR_WIDTH" height="100" />
          <rect
            class="vocab-test-chart__bar"
            :x="bar.x"
            :y="bar.y"
            :width="BAR_WIDTH"
            :height="bar.height"
          />
        </g>
      </svg>
      <div class="vocab-test-chart__ranks" aria-hidden="true">
        <span v-for="rank in ranks" :key="rank">{{ rank }}</span>
      </div>
    </div>
    <p class="vocab-test-chart__axis">{{ t('practice.test.result.axis') }}</p>
    <ul class="vocab-test-chart__numbers">
      <li v-for="bar in bars" :key="bar.band">{{ bar.label }}</li>
    </ul>
  </figure>
</template>

<style scoped>
.vocab-test-chart {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin: 0;
}

.vocab-test-chart__title {
  font-size: 0.95rem;
  font-weight: 600;
}

.vocab-test-chart__frame {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-rows: 10rem auto;
  column-gap: 0.5rem;
  row-gap: 0.3rem;
}

.vocab-test-chart__levels {
  position: relative;
  min-width: 2.5rem;
  color: var(--ui-muted);
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.vocab-test-chart__levels span {
  position: absolute;
  right: 0;
  transform: translateY(-50%);
  white-space: nowrap;
}

.vocab-test-chart__plot {
  width: 100%;
  height: 100%;
  overflow: visible;
}

.vocab-test-chart__grid {
  stroke: var(--ui-border);
  stroke-width: 1;
}

.vocab-test-chart__track {
  fill: var(--white-opacity-6);
}

.vocab-test-chart__bar {
  fill: var(--ui-accent);
}

.vocab-test-chart__ranks {
  display: flex;
  grid-column: 2;
  justify-content: space-between;
  color: var(--ui-muted);
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
}

.vocab-test-chart__axis {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.78rem;
  line-height: 1.5;
}

.vocab-test-chart__numbers {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  border: 0;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
