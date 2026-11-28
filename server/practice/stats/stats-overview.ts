import type { DailyStat, PracticeSessionKind, StatsOverview } from '../../../src/models/practice';

/**
 * Pure assembly of GET /stats/overview (SPEC 6.8 "Stats") from the rows of stats-service.ts.
 * Numeric columns may arrive as numbers or, for BIGINT / NUMERIC, as strings. Day arithmetic
 * happens in SQL; here days are only whole-day offsets relative to the requested local date.
 */

type Numeric = number | string;

export interface DailyStatRow {
  date: string;
  words: Numeric;
  new_words: Numeric;
  attempts: Numeric;
  correct: Numeric;
  active_ms: Numeric;
  sessions: Numeric;
}

export interface TotalsRow {
  words: Numeric;
  active_ms: Numeric;
  sessions: Numeric;
}

export interface KindRow {
  kind: string;
  active_ms: Numeric;
  sessions: Numeric;
}

export interface CountsRow {
  errors: Numeric;
  sentence_errors: Numeric;
  favorites: Numeric;
  mastered: Numeric;
  familiar: Numeric;
  in_review: Numeric;
  due_now: Numeric;
}

export interface StatsRows {
  /** Ascending, one row per day of the window, the last one being the requested date. */
  daily: readonly DailyStatRow[];
  totals: TotalsRow | undefined;
  /** Active days up to the requested date as offsets from it (0 = that day, -1 = the day before). */
  activeDayOffsets: readonly number[];
  byKind: readonly KindRow[];
  counts: CountsRow | undefined;
}

const SESSION_KINDS: ReadonlySet<string> = new Set<PracticeSessionKind>([
  'chapter',
  'review',
  'errors',
  'favorites',
  'listening',
  'typing',
  'drill',
]);
const NO_TOTALS: TotalsRow = { words: 0, active_ms: 0, sessions: 0 };
const NO_COUNTS: CountsRow = {
  errors: 0,
  sentence_errors: 0,
  favorites: 0,
  mastered: 0,
  familiar: 0,
  in_review: 0,
  due_now: 0,
};

function isSessionKind(kind: string): kind is PracticeSessionKind {
  return SESSION_KINDS.has(kind);
}

function toDailyStat(row: DailyStatRow): DailyStat {
  return {
    date: row.date,
    words: Number(row.words),
    newWords: Number(row.new_words),
    attempts: Number(row.attempts),
    correct: Number(row.correct),
    activeMs: Number(row.active_ms),
    sessions: Number(row.sessions),
  };
}

function emptyDay(date: string): DailyStat {
  return { date, words: 0, newWords: 0, attempts: 0, correct: 0, activeMs: 0, sessions: 0 };
}

/**
 * Consecutive active days ending at the requested date (offset 0), or at the day before when
 * that date has no activity yet.
 */
export function streakDays(activeDayOffsets: readonly number[]): number {
  const active = new Set(activeDayOffsets);
  let day = active.has(0) ? 0 : -1;
  let streak = 0;
  while (active.has(day)) {
    streak += 1;
    day -= 1;
  }
  return streak;
}

function toKindStats(rows: readonly KindRow[]): StatsOverview['byKind'] {
  return rows.flatMap((row) =>
    isSessionKind(row.kind)
      ? [{ kind: row.kind, activeMs: Number(row.active_ms), sessions: Number(row.sessions) }]
      : [],
  );
}

function toCounts(row: CountsRow): StatsOverview['counts'] {
  return {
    errors: Number(row.errors),
    sentenceErrors: Number(row.sentence_errors),
    favorites: Number(row.favorites),
    mastered: Number(row.mastered),
    familiar: Number(row.familiar),
    inReview: Number(row.in_review),
    dueNow: Number(row.due_now),
  };
}

export function buildStatsOverview(localDate: string, rows: StatsRows): StatsOverview {
  const daily = rows.daily.map(toDailyStat);
  const totals = rows.totals ?? NO_TOTALS;
  return {
    today: daily.find((day) => day.date === localDate) ?? emptyDay(localDate),
    totals: {
      words: Number(totals.words),
      activeMs: Number(totals.active_ms),
      sessions: Number(totals.sessions),
      activeDays: new Set(rows.activeDayOffsets).size,
    },
    streakDays: streakDays(rows.activeDayOffsets),
    daily,
    byKind: toKindStats(rows.byKind),
    counts: toCounts(rows.counts ?? NO_COUNTS),
  };
}
