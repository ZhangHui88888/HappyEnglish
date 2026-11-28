import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StatsOverview } from 'src/models/practice';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { statsRoutes } from '../../server/practice/routes/stats-routes';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../server/database', () => ({ getPool: () => ({ query }), withTransaction: vi.fn() }));

// The rows below are what the five queries returned on the scratch database for the fixture
// data of the report (localDate 2026-11-28, days 7); pg returns float8 / int as numbers.
const DAILY_ROWS = [
  ['2026-11-22', 0, 0, 0, 0, 0, 0],
  ['2026-11-23', 0, 0, 0, 0, 0, 0],
  ['2026-11-24', 0, 0, 0, 0, 0, 0],
  ['2026-11-25', 0, 0, 0, 0, 0, 1],
  ['2026-11-26', 1, 1, 0, 0, 120000, 1],
  ['2026-11-27', 1, 1, 1, 1, 0, 0],
  ['2026-11-28', 2, 1, 2, 1, 90000, 2],
].map(([date, words, new_words, attempts, correct, active_ms, sessions]) => ({
  date,
  words,
  new_words,
  attempts,
  correct,
  active_ms,
  sessions,
}));

// A fragment that occurs in exactly one of the five statements.
const MARKERS = {
  daily: 'generate_series',
  totals: 'FROM practice_attempts WHERE local_date <= $1::date)',
  activeDays: 'day - $1::date AS day_offset',
  byKind: 'GROUP BY kind',
  counts: 'AS due_now',
} as const;
type QueryName = keyof typeof MARKERS;

const ROWS: Record<QueryName, unknown[]> = {
  daily: DAILY_ROWS,
  totals: [{ words: 4, active_ms: 215000, sessions: 4 }],
  activeDays: [0, -1, -2, -7, -8].map((day_offset) => ({ day_offset })),
  byKind: [
    { kind: 'typing', active_ms: 120000, sessions: 1 },
    { kind: 'chapter', active_ms: 60000, sessions: 1 },
    { kind: 'listening', active_ms: 30000, sessions: 1 },
    { kind: 'review', active_ms: 0, sessions: 1 },
  ],
  counts: [
    {
      errors: 1,
      sentence_errors: 1,
      favorites: 1,
      mastered: 1,
      familiar: 2,
      in_review: 2,
      due_now: 1,
    },
  ],
};

function queryNames(sql: string): QueryName[] {
  return (Object.keys(MARKERS) as QueryName[]).filter((name) => sql.includes(MARKERS[name]));
}

function mockStatsQueries(): void {
  query.mockImplementation((sql: string) => {
    const names = queryNames(sql);
    const name = names[0];
    if (names.length !== 1 || !name) return Promise.reject(new Error(`unexpected query: ${sql}`));
    return Promise.resolve({ rows: ROWS[name] });
  });
}

function getOverview(search: string): Promise<Response | undefined> {
  const request = new Request(`http://localhost/api/practice/stats/overview${search}`);
  return dispatchRoutes(statsRoutes, request).catch(practiceErrorResponse);
}

function paramsOf(name: QueryName): unknown {
  return query.mock.calls.find(([sql]) => queryNames(sql as string).includes(name))?.[1];
}

beforeEach(() => {
  query.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/practice/stats/overview', () => {
  it('assembles the overview of the window ending at localDate', async () => {
    mockStatsQueries();
    const response = await getOverview('?localDate=2026-11-28');
    expect(response?.status).toBe(200);
    const overview = (await response?.json()) as StatsOverview;
    expect(overview.daily.map((day) => day.date)).toEqual([
      '2026-11-22',
      '2026-11-23',
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
    ]);
    expect(overview.today).toEqual({
      date: '2026-11-28',
      words: 2,
      newWords: 1,
      attempts: 2,
      correct: 1,
      activeMs: 90000,
      sessions: 2,
    });
    expect(overview.totals).toEqual({ words: 4, activeMs: 215000, sessions: 4, activeDays: 5 });
    expect(overview.streakDays).toBe(3);
    expect(overview.byKind.map((entry) => entry.kind)).toEqual([
      'typing',
      'chapter',
      'listening',
      'review',
    ]);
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

  it('anchors every query at localDate and passes the window length to the windowed ones', async () => {
    mockStatsQueries();
    await getOverview('?localDate=2026-11-28&days=30');
    expect(query).toHaveBeenCalledTimes(5);
    expect(paramsOf('daily')).toEqual(['2026-11-28', 30]);
    expect(paramsOf('byKind')).toEqual(['2026-11-28', 30]);
    expect(paramsOf('totals')).toEqual(['2026-11-28']);
    expect(paramsOf('activeDays')).toEqual(['2026-11-28']);
    expect(paramsOf('counts')).toEqual(['2026-11-28']);
  });

  it.each([
    ['', 7],
    ['&days=', 7],
    ['&days=7', 7],
    ['&days=90', 90],
  ])('uses the window of days%j', async (search, days) => {
    mockStatsQueries();
    expect((await getOverview(`?localDate=2026-11-28${search}`))?.status).toBe(200);
    expect(paramsOf('daily')).toEqual(['2026-11-28', days]);
  });

  it.each([
    ['without localDate', ''],
    ['with an impossible localDate', '?localDate=2026-02-30'],
    ['with a timestamp as localDate', '?localDate=2026-11-28T10:00:00Z'],
    ['with 6 days', '?localDate=2026-11-28&days=6'],
    ['with 91 days', '?localDate=2026-11-28&days=91'],
    ['with a fractional day count', '?localDate=2026-11-28&days=7.5'],
    ['with a non-numeric day count', '?localDate=2026-11-28&days=week'],
  ])('answers 400 validation_failed %s', async (_case, search) => {
    const response = await getOverview(search);
    expect(response?.status).toBe(400);
    expect(await response?.json()).toMatchObject({ code: 'validation_failed' });
    expect(query).not.toHaveBeenCalled();
  });

  it('answers 500 internal_error when a query fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    query.mockRejectedValue(new Error('connection refused'));
    const response = await getOverview('?localDate=2026-11-28');
    expect(response?.status).toBe(500);
    expect(await response?.json()).toMatchObject({ code: 'internal_error' });
  });

  it('only claims GET /stats/overview', async () => {
    const post = new Request('http://localhost/api/practice/stats/overview', { method: 'POST' });
    expect(await dispatchRoutes(statsRoutes, post)).toBeUndefined();
    const other = new Request('http://localhost/api/practice/stats/daily');
    expect(await dispatchRoutes(statsRoutes, other)).toBeUndefined();
  });
});
