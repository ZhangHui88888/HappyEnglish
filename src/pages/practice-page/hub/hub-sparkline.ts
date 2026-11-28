/**
 * Geometry of the study hub's small trend line, in SVG user units. The drawing scales with its
 * box, so the numbers only fix the proportions.
 */
export const SPARKLINE_WIDTH = 120;
const SPARKLINE_HEIGHT = 36;
export const SPARKLINE_VIEW_BOX = [0, 0, SPARKLINE_WIDTH, SPARKLINE_HEIGHT].join(' ');

/** Room around the line so the stroke and the end dot are never clipped. */
const INSET = 3;
const BASELINE = SPARKLINE_HEIGHT - INSET;

export interface SparkPoint {
  x: number;
  y: number;
}

export interface Sparkline {
  /** Path of the line through every value. */
  line: string;
  /** The same path closed along the baseline, for the tinted area under it. */
  area: string;
  baseline: number;
  /** Newest value; `undefined` without values. */
  last: SparkPoint | undefined;
}

const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * One point per value, spread evenly over the width (a single value sits in the middle). The
 * largest value touches the top, zero (and anything below it) lies on the baseline.
 */
function sparkPoints(values: readonly number[]): SparkPoint[] {
  const peak = Math.max(0, ...values);
  const spread = values.length > 1;
  const step = spread ? (SPARKLINE_WIDTH - 2 * INSET) / (values.length - 1) : 0;
  const start = spread ? INSET : SPARKLINE_WIDTH / 2;
  const scale = peak > 0 ? (BASELINE - INSET) / peak : 0;
  return values.map((value, index) => ({
    x: round(start + index * step),
    y: round(BASELINE - Math.max(0, value) * scale),
  }));
}

/** Paths of the trend line of `values` (oldest first). */
export function sparkline(values: readonly number[]): Sparkline {
  const points = sparkPoints(values);
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return { line: '', area: '', baseline: BASELINE, last: undefined };
  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`);
  const area = [...line, `L${last.x} ${BASELINE}`, `L${first.x} ${BASELINE}`, 'Z'];
  return { line: line.join(''), area: area.join(''), baseline: BASELINE, last };
}
