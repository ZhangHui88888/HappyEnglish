<script setup lang="ts">
/**
 * The SVG of the daily chart: a words panel above a minutes panel, one column per day on a shared
 * date axis, laid out in pixels for the measured width. Every column has a <title>; the day under
 * the pointer is the `active` model (the newest day when the pointer leaves).
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DailyStat } from 'src/models/practice';
import { layoutDailyChart, type ChartPanel } from './daily-chart-layout';
import { MS_PER_MINUTE } from './stats-values';
import { useElementWidth } from './useElementWidth';
import { useStatsFormat } from './useStatsFormat';

interface PanelView {
  key: 'words' | 'minutes';
  label: string;
  maxLabel: string;
  panel: ChartPanel;
  /** Tooltip of each column, in day order. */
  titles: string[];
}

/** Width used until the frame has been measured (and in tests, where nothing is laid out). */
const FALLBACK_WIDTH = 640;

const props = defineProps<{ days: DailyStat[]; label: string }>();
const active = defineModel<number>('active', { required: true });

const { t } = useI18n();
const format = useStatsFormat();

const frame = ref<HTMLElement | null>(null);
const width = useElementWidth(frame, FALLBACK_WIDTH);

const layout = computed(() =>
  layoutDailyChart(
    {
      words: props.days.map((day) => day.words),
      minutes: props.days.map((day) => day.activeMs / MS_PER_MINUTE),
    },
    width.value,
  ),
);

function panelView(
  key: PanelView['key'],
  panel: ChartPanel,
  valueOf: (day: DailyStat) => string,
): PanelView {
  const label = t(`practice.stats.chart.${key}`);
  return {
    key,
    label,
    maxLabel: format.count(panel.max),
    panel,
    titles: props.days.map((day) =>
      t('practice.stats.chart.barTitle', {
        date: format.day(day.date),
        series: label,
        value: valueOf(day),
      }),
    ),
  };
}

const panels = computed<PanelView[]>(() => [
  panelView('words', layout.value.words, (day) => format.count(day.words)),
  panelView('minutes', layout.value.minutes, (day) => format.minutes(day.activeMs)),
]);

const ticks = computed(() =>
  layout.value.ticks.map((tick) => ({
    ...tick,
    label: format.day(props.days[tick.index]?.date ?? '', 'axis'),
  })),
);

/** The day under the pointer: the plot is split into equal slots, one per day. */
function onPointerMove(event: PointerEvent): void {
  const target = event.currentTarget;
  if (!(target instanceof Element) || props.days.length === 0) return;
  const box = target.getBoundingClientRect();
  if (box.width <= 0) return;
  const index = Math.floor(((event.clientX - box.left) / box.width) * props.days.length);
  active.value = Math.min(props.days.length - 1, Math.max(0, index));
}

function onPointerLeave(): void {
  active.value = props.days.length - 1;
}
</script>

<template>
  <div ref="frame" class="stats-plot">
    <svg
      class="stats-plot__svg"
      :viewBox="`0 0 ${layout.width} ${layout.height}`"
      role="img"
      :aria-label="label"
      @pointermove="onPointerMove"
      @pointerleave="onPointerLeave"
    >
      <g v-for="view in panels" :key="view.key" :class="`stats-plot__panel--${view.key}`">
        <text class="stats-plot__caption" x="0" :y="view.panel.captionY">{{ view.label }}</text>
        <text
          class="stats-plot__caption"
          :x="layout.width"
          :y="view.panel.captionY"
          text-anchor="end"
        >
          {{ view.maxLabel }}
        </text>
        <line
          class="stats-plot__grid"
          x1="0"
          :x2="layout.width"
          :y1="view.panel.top"
          :y2="view.panel.top"
        />
        <line
          class="stats-plot__axis"
          x1="0"
          :x2="layout.width"
          :y1="view.panel.baseline"
          :y2="view.panel.baseline"
        />
        <g
          v-for="(column, index) in view.panel.columns"
          :key="index"
          class="stats-plot__column"
          :class="{ 'stats-plot__column--active': index === active }"
        >
          <title>{{ view.titles[index] }}</title>
          <rect
            class="stats-plot__hit"
            :x="column.slotX"
            :y="view.panel.top"
            :width="column.slotWidth"
            :height="view.panel.height"
          />
          <path
            class="stats-plot__bar"
            :class="{ 'stats-plot__bar--zero': column.zero }"
            :d="column.path"
          />
        </g>
      </g>
      <text
        v-for="tick in ticks"
        :key="tick.index"
        class="stats-plot__tick"
        :x="tick.x"
        :y="layout.axisY"
        :text-anchor="tick.anchor"
      >
        {{ tick.label }}
      </text>
    </svg>
  </div>
</template>

<style scoped>
.stats-plot {
  width: 100%;
  min-width: 0;
}

.stats-plot__svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
  touch-action: pan-y;
}

.stats-plot__caption,
.stats-plot__tick {
  fill: var(--ui-muted);
  font-size: 11px;
}

.stats-plot__tick {
  font-variant-numeric: tabular-nums;
}

.stats-plot__grid,
.stats-plot__axis {
  stroke-width: 1;
  shape-rendering: crispEdges;
}

.stats-plot__grid {
  stroke: var(--white-opacity-8);
}

.stats-plot__axis {
  stroke: var(--white-opacity-20);
}

.stats-plot__hit {
  fill: transparent;
}

.stats-plot__column--active .stats-plot__hit {
  fill: var(--white-opacity-5);
}

.stats-plot__bar {
  fill: var(--ui-accent);
  transition: opacity 120ms ease;
}

.stats-plot__bar--zero {
  fill: var(--white-opacity-25);
}

.stats-plot__svg:hover .stats-plot__column:not(.stats-plot__column--active) .stats-plot__bar {
  opacity: 0.5;
}

@media (prefers-reduced-motion: reduce) {
  .stats-plot__bar {
    transition: none;
  }
}
</style>
