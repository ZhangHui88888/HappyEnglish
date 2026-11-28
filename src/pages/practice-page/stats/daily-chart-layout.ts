/**
 * Pixel geometry of the daily chart: two column panels, words above minutes, sharing one date
 * axis. Each panel has its own scale from zero to a clean maximum, so the two measures are never
 * drawn against each other's axis. A day without activity keeps its slot and gets a short stub on
 * the baseline, so empty days stay visible.
 */

export interface DailyChartSeries {
  words: readonly number[];
  minutes: readonly number[];
}

export interface ChartColumn {
  /** Left edge and width of the day's slot (the hover target of the column). */
  slotX: number;
  slotWidth: number;
  /** The column, rounded at the top and square at the baseline. */
  path: string;
  /** The day has no value: `path` is the stub on the baseline. */
  zero: boolean;
}

export interface ChartPanel {
  /** Baseline of the panel caption (name on the left, maximum on the right). */
  captionY: number;
  /** y of the top gridline (the maximum). */
  top: number;
  /** y of the zero line. */
  baseline: number;
  height: number;
  /** Value of the top gridline: the largest value rounded up to a clean number, at least 1. */
  max: number;
  columns: ChartColumn[];
}

export interface ChartTick {
  /** Index of the labelled day. */
  index: number;
  x: number;
  anchor: 'start' | 'middle' | 'end';
}

export interface DailyChartLayout {
  width: number;
  height: number;
  words: ChartPanel;
  minutes: ChartPanel;
  /** Labelled days: always the newest one, then every n-th day going back. */
  ticks: ChartTick[];
  /** Baseline of the date labels. */
  axisY: number;
}

interface Slot {
  x: number;
  width: number;
  center: number;
  columnX: number;
  columnWidth: number;
}

const MIN_WIDTH = 160;
const CAPTION_HEIGHT = 20;
const CAPTION_BASELINE = 13;
const WORDS_PLOT_HEIGHT = 96;
const MINUTES_PLOT_HEIGHT = 64;
const PANEL_GAP = 14;
const AXIS_GAP = 17;
const BOTTOM_PADDING = 5;
const MAX_COLUMN_WIDTH = 24;
const COLUMN_GAP = 2;
/** Share of its slot a column may fill; the rest is air between the days. */
const COLUMN_FILL = 0.62;
const CORNER_RADIUS = 4;
const MIN_COLUMN_HEIGHT = 3;
const ZERO_STUB_HEIGHT = 2;
const MIN_TICK_SPACING = 52;
/** A date label centred closer than this to an edge is anchored to that edge instead. */
const EDGE_LABEL_ROOM = 22;
const NICE_STEPS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** The smallest clean number (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10ⁿ, whole) ≥ `value`, at least 1. */
export function niceMaximum(value: number): number {
  if (!(value > 0)) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = NICE_STEPS.find((candidate) => round2(candidate * magnitude) >= value) ?? 10;
  return Math.max(1, Math.ceil(round2(step * magnitude)));
}

/** A column path with rounded top corners and a square foot on the baseline. */
export function columnPath(x: number, y: number, width: number, height: number): string {
  const radius = Math.min(CORNER_RADIUS, width / 2, height);
  const left = round2(x);
  const right = round2(x + width);
  const top = round2(y);
  const foot = round2(y + height);
  const shoulder = round2(y + radius);
  return (
    `M${left} ${foot}V${shoulder}Q${left} ${top} ${round2(x + radius)} ${top}` +
    `H${round2(x + width - radius)}Q${right} ${top} ${right} ${shoulder}V${foot}Z`
  );
}

function buildSlots(count: number, width: number): Slot[] {
  const slotWidth = width / Math.max(count, 1);
  const columnWidth = Math.max(
    1,
    Math.min(MAX_COLUMN_WIDTH, slotWidth * COLUMN_FILL, slotWidth - COLUMN_GAP),
  );
  return Array.from({ length: count }, (_unused, index) => {
    const x = index * slotWidth;
    return {
      x: round2(x),
      width: round2(slotWidth),
      center: round2(x + slotWidth / 2),
      columnX: x + (slotWidth - columnWidth) / 2,
      columnWidth,
    };
  });
}

function columnHeight(value: number, max: number, plotHeight: number): number {
  return Math.max(MIN_COLUMN_HEIGHT, (value / max) * plotHeight);
}

function buildPanel(
  values: readonly number[],
  top: number,
  plotHeight: number,
  slots: readonly Slot[],
): ChartPanel {
  const max = niceMaximum(Math.max(0, ...values));
  const baseline = top + plotHeight;
  const columns = slots.map((slot, index): ChartColumn => {
    const value = values[index] ?? 0;
    const zero = !(value > 0);
    const height = zero ? ZERO_STUB_HEIGHT : columnHeight(value, max, plotHeight);
    return {
      slotX: slot.x,
      slotWidth: slot.width,
      path: columnPath(slot.columnX, baseline - height, slot.columnWidth, height),
      zero,
    };
  });
  return {
    captionY: top - CAPTION_HEIGHT + CAPTION_BASELINE,
    top,
    baseline,
    height: plotHeight,
    max,
    columns,
  };
}

function tickAt(index: number, center: number, width: number): ChartTick {
  if (center < EDGE_LABEL_ROOM) return { index, x: 0, anchor: 'start' };
  if (center > width - EDGE_LABEL_ROOM) return { index, x: width, anchor: 'end' };
  return { index, x: center, anchor: 'middle' };
}

function buildTicks(slots: readonly Slot[], width: number): ChartTick[] {
  const slotWidth = slots[0]?.width ?? width;
  const step = Math.max(1, Math.ceil(MIN_TICK_SPACING / Math.max(slotWidth, 1)));
  const last = slots.length - 1;
  return slots.flatMap((slot, index) =>
    (last - index) % step === 0 ? [tickAt(index, slot.center, width)] : [],
  );
}

/** Lays out one column per day for a chart `width` pixels wide. */
export function layoutDailyChart(series: DailyChartSeries, width: number): DailyChartLayout {
  const chartWidth = Math.max(MIN_WIDTH, Math.round(width));
  const slots = buildSlots(Math.max(series.words.length, series.minutes.length), chartWidth);
  const words = buildPanel(series.words, CAPTION_HEIGHT, WORDS_PLOT_HEIGHT, slots);
  const minutesTop = words.baseline + PANEL_GAP + CAPTION_HEIGHT;
  const minutes = buildPanel(series.minutes, minutesTop, MINUTES_PLOT_HEIGHT, slots);
  const axisY = minutes.baseline + AXIS_GAP;
  return {
    width: chartWidth,
    height: axisY + BOTTOM_PADDING,
    words,
    minutes,
    ticks: buildTicks(slots, chartWidth),
    axisY,
  };
}
