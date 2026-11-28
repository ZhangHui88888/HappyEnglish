import { describe, expect, it } from 'vitest';
import {
  buildStatsOverview,
  streakDays,
  type DailyStatRow,
  type StatsRows,
} from '../../server/practice/stats/stats-overview';

function dayRow(date: string, overrides: Partial<DailyStatRow> = {}): DailyStatRow {
  return {
    date,
    words: 0,
    new_words: 0,
    attempts: 0,
    correct: 0,
    active_ms: 0,
    sessions: 0,
    ...overrides,
  };
}

function rows(overrides: Partial<StatsRows> = {}): StatsRows {
  return {
    daily: [dayRow('2026-11-27'), dayRow('2026-11-28')],
    totals: { words: 0, active_ms: 0, sessions: 0 },
    activeDayOffsets: [],
    byKind: [],
    counts: {
      errors: 0,
      sentence_errors: 0,
      favorites: 0,
      mastered: 0,
      familiar: 0,
      in_review: 0,
      due_now: 0,
    },
    ...overrides,
  };
}

describe('streakDays', () => {
  it.each([
    ['no activity at all', [], 0],
    ['only today', [0], 1],
    ['today and the two days before, then a gap', [0, -1, -2, -4], 3],
    ['nothing today yet: counts back from yesterday', [-1, -2, -3], 3],
    ['nothing today and nothing yesterday', [-2, -3], 0],
    ['today, then a gap', [0, -2, -3], 1],
    ['unsorted and repeated offsets', [-2, 0, -1, 0, -1], 3],
    ['future offsets are ignored', [1, 2, 0], 1],
  ])('%s', (_case, offsets, expected) => {
    expect(streakDays(offsets)).toBe(expected);
  });
});

describe('buildStatsOverview', () => {
  it('maps the daily rows in order and converts string numbers', () => {
    const overview = buildStatsOverview(
      '2026-11-28',
      rows({
        daily: [
          dayRow('2026-11-27', { words: '1', new_words: '1', attempts: '1', correct: '1' }),
          dayRow('2026-11-28', {
            words: 2,
            attempts: 2,
            correct: 1,
            active_ms: '90000',
            sessions: 2,
          }),
        ],
      }),
    );
    expect(overview.daily).toEqual([
      {
        date: '2026-11-27',
        words: 1,
        newWords: 1,
        attempts: 1,
        correct: 1,
        activeMs: 0,
        sessions: 0,
      },
      {
        date: '2026-11-28',
        words: 2,
        newWords: 0,
        attempts: 2,
        correct: 1,
        activeMs: 90000,
        sessions: 2,
      },
    ]);
  });

  it('takes today from the row of the requested date', () => {
    const overview = buildStatsOverview(
      '2026-11-28',
      rows({ daily: [dayRow('2026-11-28', { words: 5 }), dayRow('2026-11-27', { words: 9 })] }),
    );
    expect(overview.today).toMatchObject({ date: '2026-11-28', words: 5 });
  });

  it('falls back to an empty today when the window has no row for it', () => {
    expect(buildStatsOverview('2026-11-28', rows({ daily: [] })).today).toEqual({
      date: '2026-11-28',
      words: 0,
      newWords: 0,
      attempts: 0,
      correct: 0,
      activeMs: 0,
      sessions: 0,
    });
  });

  it('reports totals, active days and the streak from the active-day offsets', () => {
    const overview = buildStatsOverview(
      '2026-11-28',
      rows({
        totals: { words: 4, active_ms: '215000', sessions: '4' },
        activeDayOffsets: [0, -1, -2, -7, -8],
      }),
    );
    expect(overview.totals).toEqual({ words: 4, activeMs: 215000, sessions: 4, activeDays: 5 });
    expect(overview.streakDays).toBe(3);
  });

  it('counts each active day once', () => {
    const overview = buildStatsOverview('2026-11-28', rows({ activeDayOffsets: [0, 0, -1] }));
    expect(overview.totals.activeDays).toBe(2);
  });

  it('maps the kinds and drops a kind that is not a session kind', () => {
    const overview = buildStatsOverview(
      '2026-11-28',
      rows({
        byKind: [
          { kind: 'typing', active_ms: 120000, sessions: 1 },
          { kind: 'chapter', active_ms: '60000', sessions: '1' },
          { kind: 'mystery', active_ms: 5, sessions: 1 },
          { kind: 'review', active_ms: 0, sessions: 1 },
        ],
      }),
    );
    expect(overview.byKind).toEqual([
      { kind: 'typing', activeMs: 120000, sessions: 1 },
      { kind: 'chapter', activeMs: 60000, sessions: 1 },
      { kind: 'review', activeMs: 0, sessions: 1 },
    ]);
  });

  it('maps the counters', () => {
    const overview = buildStatsOverview(
      '2026-11-28',
      rows({
        counts: {
          errors: 1,
          sentence_errors: '1',
          favorites: 1,
          mastered: 1,
          familiar: 2,
          in_review: 2,
          due_now: 1,
        },
      }),
    );
    expect(overview.counts).toEqual({
      errors: 1,
      sentenceErrors: 1,
      favorites: 1,
      mastered: 1,
      familiar: 2,
      inReview: 2,
      dueNow: 1,
    });
  });

  it('answers zeros when the aggregate rows are missing', () => {
    const overview = buildStatsOverview(
      '2026-11-28',
      rows({ totals: undefined, counts: undefined }),
    );
    expect(overview.totals).toEqual({ words: 0, activeMs: 0, sessions: 0, activeDays: 0 });
    expect(Object.values(overview.counts)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(overview.streakDays).toBe(0);
  });
});
