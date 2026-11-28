import type { RandomSource } from './drill-types';

/** Park–Miller "minimal standard" generator: state' = state · 48271 mod (2^31 − 1). */
const LEHMER_MODULUS = 2_147_483_647;
const LEHMER_MULTIPLIER = 48_271;
/** Steps skipped at the start, so that small neighbouring seeds do not begin alike. */
const WARM_UP_STEPS = 4;

/** Deterministic random source: the same seed always gives the same sequence. */
export function createSeededRandom(seed: number): RandomSource {
  let state = (Math.abs(Math.trunc(seed)) % (LEHMER_MODULUS - 1)) + 1;
  const step = (): number => {
    state = (state * LEHMER_MULTIPLIER) % LEHMER_MODULUS;
    return (state - 1) / (LEHMER_MODULUS - 1);
  };
  for (let skipped = 0; skipped < WARM_UP_STEPS; skipped += 1) step();
  return step;
}

/** Whole number in [min, max]. */
export function randomInt(random: RandomSource, min: number, max: number): number {
  const span = max - min + 1;
  return min + Math.min(span - 1, Math.floor(random() * span));
}

/** One element of a non-empty list. */
export function pick<T>(random: RandomSource, list: readonly T[]): T {
  const value = list[randomInt(random, 0, list.length - 1)];
  if (value === undefined) throw new RangeError('pick() needs a non-empty list');
  return value;
}

/** One value of `[weight, value]` entries, chosen with probability weight / total weight. */
export function pickWeighted<T>(
  random: RandomSource,
  entries: readonly (readonly [number, T])[],
): T {
  const total = entries.reduce((sum, [weight]) => sum + weight, 0);
  let threshold = random() * total;
  for (const [weight, value] of entries) {
    threshold -= weight;
    if (threshold < 0) return value;
  }
  const last = entries.at(-1);
  if (!last) throw new RangeError('pickWeighted() needs at least one entry');
  return last[1];
}

/** `length` characters drawn from `alphabet`. */
export function randomChars(random: RandomSource, alphabet: string, length: number): string {
  return Array.from({ length }, () => pick(random, [...alphabet])).join('');
}

/** Duplicates removed, first occurrence kept. */
export function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
