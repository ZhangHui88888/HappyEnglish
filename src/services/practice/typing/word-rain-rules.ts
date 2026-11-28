/**
 * Numbers of the "word rain" typing game: how fast words fall and arrive per level, how many
 * may be on screen, how clears are scored, and a small seeded random generator so that a game
 * is reproducible in tests.
 */

export const RAIN_RULES = {
  lives: 3,
  /** Cleared words per level. */
  wordsPerLevel: 10,
  /** Time a word needs from the top to the ground on level 1, and the fastest it gets. */
  firstFallMs: 11_000,
  minFallMs: 4_000,
  /** Each level multiplies the fall time by this. */
  fallFactor: 0.9,
  /** Time between two new words on level 1, the shortest it gets, and the factor per level. */
  firstSpawnMs: 2_400,
  minSpawnMs: 800,
  spawnFactor: 0.88,
  /** prefers-reduced-motion: words fall this much slower and arrive this much less often. */
  slowMotionFactor: 1.5,
  /** A lane takes a new word once its newest word has fallen this far (share of the height). */
  laneClearance: 0.2,
  /** Wait before trying again when no lane is free or the screen is full. */
  spawnRetryMs: 150,
  /** Longest simulated step; a longer gap between frames (a stalled tab) is not one big jump. */
  maxStepMs: 250,
  pointsPerCharacter: 10,
  /** Every this many clears in a row without a mistake raise the multiplier by one. */
  comboStep: 5,
  maxMultiplier: 5,
  minLanes: 2,
  maxLanes: 8,
} as const;

export function rainLevel(cleared: number): number {
  return 1 + Math.floor(Math.max(cleared, 0) / RAIN_RULES.wordsPerLevel);
}

const slowed = (ms: number, slowMotion: boolean): number =>
  slowMotion ? ms * RAIN_RULES.slowMotionFactor : ms;

/** Time a word needs to reach the ground on `level`. */
export function fallDurationMs(level: number, slowMotion: boolean): number {
  const ms = RAIN_RULES.firstFallMs * RAIN_RULES.fallFactor ** (level - 1);
  return slowed(Math.max(RAIN_RULES.minFallMs, ms), slowMotion);
}

/** Time between two new words on `level`. */
export function spawnIntervalMs(level: number, slowMotion: boolean): number {
  const ms = RAIN_RULES.firstSpawnMs * RAIN_RULES.spawnFactor ** (level - 1);
  return slowed(Math.max(RAIN_RULES.minSpawnMs, ms), slowMotion);
}

/** Words allowed on screen at once: three on level 1, one more per level, two per lane at most. */
export function maxWordsOnScreen(level: number, lanes: number): number {
  return Math.min(lanes * 2, level + 2);
}

/** ×1 for the first clears of a streak, one more every `comboStep` clears, at most ×5. */
export function comboMultiplier(combo: number): number {
  const step = Math.floor(Math.max(combo, 0) / RAIN_RULES.comboStep);
  return Math.min(RAIN_RULES.maxMultiplier, 1 + step);
}

/** Points for clearing `word` with `combo` clears in a row before it. */
export function wordPoints(word: string, combo: number): number {
  return word.length * RAIN_RULES.pointsPerCharacter * comboMultiplier(combo);
}

export function clampLanes(lanes: number): number {
  const whole = Number.isFinite(lanes) ? Math.round(lanes) : RAIN_RULES.minLanes;
  return Math.min(RAIN_RULES.maxLanes, Math.max(RAIN_RULES.minLanes, whole));
}

/** Lanes for a field of this width: narrow phones get three, wide screens five. */
export function lanesForWidth(width: number): number {
  if (width < 520) return 3;
  return width < 960 ? 4 : 5;
}

/** One step of mulberry32: a number in [0, 1) and the generator's next state. */
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) | 0;
  let mixed = Math.imul(next ^ (next >>> 15), next | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return { value: ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296, state: next };
}

/** The indices 0…count−1 in a random order (Fisher–Yates). */
export function shuffledIndices(count: number, state: number): { order: number[]; state: number } {
  const order = Array.from({ length: count }, (_unused, index) => index);
  let random = state;
  for (let index = order.length - 1; index > 0; index -= 1) {
    const draw = nextRandom(random);
    random = draw.state;
    const other = Math.floor(draw.value * (index + 1));
    const current = order[index] ?? index;
    order[index] = order[other] ?? other;
    order[other] = current;
  }
  return { order, state: random };
}
