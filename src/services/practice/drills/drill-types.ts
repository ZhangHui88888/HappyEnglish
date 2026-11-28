import type { DictionaryAccent } from 'src/models/learning';

/** The four generated listening drills (route query `type`, activity session `mode`). */
export type DrillType = 'numbers' | 'dates' | 'codes' | 'names';

export const DRILL_TYPES: readonly DrillType[] = ['numbers', 'dates', 'codes', 'names'];

export const DEFAULT_DRILL_COUNT = 10;

/** Items per drill offered by the Drills view. */
export const DRILL_COUNTS: readonly number[] = [DEFAULT_DRILL_COUNT, 20, 30];

/** Range the route query `count` may take; anything else falls back to the default. */
const COUNT_RANGE = { min: 1, max: 50 } as const;

/** What an item asks for; the UI names it with `practice.drills.hints.<hint>`. */
export type DrillHint =
  | 'number'
  | 'decimal'
  | 'price'
  | 'percentage'
  | 'date'
  | 'year'
  | 'time'
  | 'phone'
  | 'postcode'
  | 'reference'
  | 'surname'
  | 'place'
  | 'word';

export interface DrillItem {
  /** The written answer in its usual form, shown on reveal. */
  answer: string;
  /** Every written form that counts as right, `answer` included (see `normalizeDrillAnswer`). */
  accepted: string[];
  /** What the voice reads: letters, digits, spaces and `, . ! ? ; : ' -` only. */
  spoken: string;
  hint?: DrillHint;
}

/** Uniform number in [0, 1), like `Math.random`. */
export type RandomSource = () => number;

export interface DrillOptions {
  random: RandomSource;
  /**
   * Voice of the session: British items say "zed", "nought" and "the third of March" and write
   * "3 March"; American ones say "zee", "zero" and "March third" and write "March 3".
   */
  accent: DictionaryAccent;
}

/** Makes one item of some kind. */
export type DrillItemFactory = (options: DrillOptions) => DrillItem;

/** A factory with its relative frequency inside a drill. */
export type WeightedFactory = readonly [weight: number, factory: DrillItemFactory];

export function isDrillType(value: unknown): value is DrillType {
  return DRILL_TYPES.some((type) => type === value);
}

/** The route query `count` as a whole number of items; the default when it is not a valid one. */
export function parseDrillCount(value: unknown): number {
  const count = typeof value === 'string' && /^\d{1,3}$/.test(value) ? Number(value) : NaN;
  return count >= COUNT_RANGE.min && count <= COUNT_RANGE.max ? count : DEFAULT_DRILL_COUNT;
}

/** The route query `seed` of a drill round (1 … 2³¹ − 2); `undefined` when absent or invalid. */
export function parseDrillSeed(value: unknown): number | undefined {
  const seed = typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : NaN;
  return seed <= 2_147_483_646 ? seed : undefined;
}
