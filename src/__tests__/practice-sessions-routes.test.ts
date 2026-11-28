import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import type { PracticeSession } from 'src/models/practice';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { sessionsRoutes } from '../../server/practice/routes/sessions-routes';
import {
  endReplacedSessions,
  endUnfinishedChapterSessions,
  loadChapterSessionSummaries,
  loadCompletedChapterCounts,
} from '../../server/practice/sessions/session-queries';

type Row = Record<string, unknown>;
type Handler = (params: unknown[], sql: string) => Row[];

const { handlers, query, txQuery } = vi.hoisted(() => {
  const handlers: Array<{ pattern: RegExp; handle: Handler }> = [];
  const route = async (sql: string, params: unknown[] = []) => {
    const entry = handlers.find((candidate) => candidate.pattern.test(sql));
    if (!entry) throw new Error(`unexpected SQL: ${sql}`);
    return { rows: await Promise.resolve(entry.handle(params, sql)) };
  };
  return { handlers, query: vi.fn(route), txQuery: vi.fn(route) };
});

vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: (operation: (client: unknown) => Promise<unknown>) =>
    operation({ query: txQuery }),
}));

const DAY = '2026-11-28';

/** The bodies of these endpoints: `{ session }`, `{ sessions }` or `{ error, code }`. */
interface SessionsBody {
  session: PracticeSession;
  sessions: PracticeSession[];
  code: string;
}
const SESSION_SQL = /FROM practice_sessions s\s+LEFT JOIN word_books/;

function on(pattern: RegExp, handle: Handler): void {
  handlers.unshift({ pattern, handle });
}

function sessionRow(overrides: Row = {}): Row {
  return {
    id: 7,
    kind: 'chapter',
    mode: 'dictation',
    title: 'IELTS',
    local_date: '2026-11-27',
    started_at: new Date('2026-11-27T08:00:00.000Z'),
    ended_at: null,
    active_ms: 1000,
    total_items: 10,
    completed_items: 4,
    correct_items: 3,
    wrong_items: 1,
    is_completed: false,
    meta: { subset: true },
    chapter_position: 2,
    book_id: 1,
    book_kind: 'builtin',
    book_title: 'IELTS',
    builtin_key: 'ielts',
    chapter_id: 102,
    chapter_number: 2,
    chapter_title: 'Unit 2',
    material_id: null,
    material_title: null,
    word_keys: ['apple'],
    ...overrides,
  };
}

async function call(method: string, path: string, body?: unknown) {
  const init: RequestInit = {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
  const response = await dispatchRoutes(
    sessionsRoutes,
    new Request(`http://localhost/api/practice${path}`, init),
  ).catch(practiceErrorResponse);
  if (!response) throw new Error('no route matched');
  return { status: response.status, body: (await response.json()) as SessionsBody };
}

const sqlOf = (mock: typeof query, pattern: RegExp) =>
  mock.mock.calls.filter(([sql]) => pattern.test(String(sql)));

beforeEach(() => {
  handlers.length = 0;
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PATCH /sessions/:id', () => {
  const LOCK_SQL =
    /^SELECT kind, is_completed, meta @> '\{"studyMode": true\}' AS study_mode\s+FROM practice_sessions WHERE id = \$1 FOR UPDATE/;
  const RECLASSIFY_SQL = /^UPDATE practice_sessions o SET ended_at/;
  let current: Row;

  beforeEach(() => {
    current = { kind: 'chapter', is_completed: false, study_mode: false };
    on(SESSION_SQL, () => [sessionRow({ active_ms: 121_000, is_completed: true })]);
    on(LOCK_SQL, () => [current]);
    on(RECLASSIFY_SQL, () => []);
    on(/^UPDATE practice_sessions SET/, () => []);
    on(/^INSERT INTO practice_daily_time/, () => []);
  });

  const patch = (body: Row, id = 7) => call('PATCH', `/sessions/${id}`, body);
  const patchParams = () => sqlOf(txQuery, /^UPDATE practice_sessions SET/)[0]?.[1];
  const dailyParams = () =>
    sqlOf(txQuery, /^INSERT INTO practice_daily_time/).map(([, params]) => params);

  it('adds the capped delta, overwrites given counters, merges meta and completes once', async () => {
    const { status, body } = await patch({
      localDate: DAY,
      activeMsDelta: 500_000,
      totalItems: 10,
      correctItems: 8,
      meta: { studyMode: true },
      isCompleted: true,
    });
    expect(status).toBe(200);
    expect(patchParams()).toEqual([7, 120_000, 10, null, 8, null, true, '{"studyMode":true}']);
    expect(dailyParams()).toEqual([[DAY, 'chapter', 120_000, 1]]);
    expect(body.session.activeMs).toBe(121_000);
  });

  it('keeps ended_at and the completion one-way in SQL', async () => {
    await patch({ localDate: DAY, isCompleted: true });
    const sql = String(sqlOf(txQuery, /^UPDATE practice_sessions SET/)[0]?.[0]);
    expect(sql).toMatch(/is_completed = is_completed OR \$7/);
    expect(sql).toMatch(
      /ended_at = CASE WHEN \$7 THEN COALESCE\(ended_at, now\(\)\) ELSE ended_at END/,
    );
    expect(sql).toMatch(/meta = meta \|\| \$8::jsonb/);
    expect(sql).toMatch(/total_items = COALESCE\(\$3, total_items\)/);
  });

  it('does not count an already completed session again', async () => {
    current = { kind: 'review', is_completed: true };
    await patch({ localDate: DAY, activeMsDelta: 3000, isCompleted: true });
    expect(dailyParams()).toEqual([[DAY, 'review', 3000, 0]]);
  });

  it('books the time on the date of the patch, not the start date of the session', async () => {
    await patch({ localDate: '2026-11-29', activeMsDelta: 59_999.6 });
    expect(dailyParams()).toEqual([['2026-11-29', 'chapter', 60_000, 0]]);
  });

  it('writes no daily row when there is neither time nor a completion', async () => {
    await patch({ localDate: DAY, completedItems: 5, activeMsDelta: -40 });
    expect(patchParams()).toEqual([7, 0, null, 5, null, null, false, '{}']);
    expect(dailyParams()).toEqual([]);
  });

  it('reclassifies a chapter session that turns into a study-mode session, before patching it', async () => {
    await patch({ localDate: DAY, meta: { studyMode: true } });
    expect(txQuery.mock.calls.map(([sql]) => String(sql))).toEqual([
      expect.stringMatching(/^SELECT kind, is_completed/),
      expect.stringMatching(/^UPDATE practice_sessions o SET ended_at = NULL/),
      expect.stringMatching(/^UPDATE practice_sessions o SET ended_at = now\(\)/),
      expect.stringMatching(/^UPDATE practice_sessions SET/),
      expect.stringMatching(/^SELECT s\.id::int AS id/),
    ]);
    const [giveBack, endOlder] = sqlOf(txQuery, RECLASSIFY_SQL);
    expect(giveBack?.[1]).toEqual([7]);
    expect(endOlder?.[1]).toEqual([7]);
    // Only the regular sessions its own start ended (same transaction → same timestamp), only
    // while nothing was answered in it and it is still open.
    const giveBackSql = String(giveBack?.[0]);
    expect(giveBackSql).toMatch(
      /o\.chapter_id = s\.chapter_id AND o\.id <> s\.id AND o\.ended_at = s\.started_at/,
    );
    expect(giveBackSql).toMatch(
      /NOT EXISTS \(SELECT 1 FROM practice_attempts a WHERE a\.session_id = s\.id\)/,
    );
    expect(giveBackSql).toMatch(/s\.ended_at IS NULL AND NOT s\.is_completed/);
    expect(giveBackSql).toMatch(
      /NOT o\.is_completed AND o\.kind = 'chapter' AND o\.mode <> 'walkman'/,
    );
    const endOlderSql = String(endOlder?.[0]);
    expect(endOlderSql).toMatch(
      /o\.started_at < s\.started_at AND NOT o\.is_completed AND o\.ended_at IS NULL/,
    );
    expect(endOlderSql).toMatch(/AND NOT \(o\.kind = 'chapter' AND o\.mode <> 'walkman'/);
  });

  it.each([
    ['a session already in study mode', { study_mode: true }, { studyMode: true }],
    ['a review session', { kind: 'review' }, { studyMode: true }],
    ['studyMode false', {}, { studyMode: false }],
    ['other meta', {}, { note: 'x' }],
  ])('does not reclassify %s', async (_label, locked, meta) => {
    current = { ...current, ...locked };
    await patch({ localDate: DAY, meta });
    expect(sqlOf(txQuery, RECLASSIFY_SQL)).toHaveLength(0);
    expect(sqlOf(txQuery, /^UPDATE practice_sessions SET/)).toHaveLength(1);
  });

  it('answers 404 session_not_found for a missing session', async () => {
    on(LOCK_SQL, () => []);
    const { status, body } = await patch({ localDate: DAY, activeMsDelta: 1000 });
    expect(status).toBe(404);
    expect(body.code).toBe('session_not_found');
    expect(sqlOf(txQuery, /^UPDATE practice_sessions/)).toHaveLength(0);
  });

  it.each([
    ['no local date', { activeMsDelta: 10 }],
    ['a delta that is not a number', { localDate: DAY, activeMsDelta: '10' }],
    ['a negative counter', { localDate: DAY, wrongItems: -1 }],
    ['an isCompleted that is not a boolean', { localDate: DAY, isCompleted: 1 }],
    ['meta that is not an object', { localDate: DAY, meta: ['x'] }],
  ])('answers 400 for %s', async (_label, body) => {
    const response = await patch(body);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('validation_failed');
    expect(txQuery).not.toHaveBeenCalled();
  });
});

describe('GET /sessions', () => {
  it('lists the newest sessions with their references and without word keys', async () => {
    on(SESSION_SQL, () => [
      sessionRow({ ended_at: new Date('2026-11-27T09:00:00.000Z') }),
      sessionRow({
        id: 6,
        kind: 'listening',
        mode: 'marking',
        title: 'Chapter 3',
        book_id: null,
        book_kind: null,
        book_title: null,
        builtin_key: null,
        chapter_id: null,
        chapter_number: null,
        chapter_title: null,
        chapter_position: null,
        material_id: 12,
        material_title: 'The Hobbit 3',
        meta: null,
      }),
    ]);
    const { status, body } = await call('GET', '/sessions');
    expect(status).toBe(200);
    expect(body.sessions).toEqual([
      {
        id: 7,
        kind: 'chapter',
        mode: 'dictation',
        title: 'IELTS',
        book: { id: 1, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' },
        chapterPosition: 2,
        chapter: { id: 102, position: 2, title: 'Unit 2' },
        localDate: '2026-11-27',
        startedAt: '2026-11-27T08:00:00.000Z',
        endedAt: '2026-11-27T09:00:00.000Z',
        activeMs: 1000,
        totalItems: 10,
        completedItems: 4,
        correctItems: 3,
        wrongItems: 1,
        isCompleted: false,
        meta: { subset: true },
      },
      {
        id: 6,
        kind: 'listening',
        mode: 'marking',
        title: 'Chapter 3',
        material: { id: 12, title: 'The Hobbit 3' },
        localDate: '2026-11-27',
        startedAt: '2026-11-27T08:00:00.000Z',
        activeMs: 1000,
        totalItems: 10,
        completedItems: 4,
        correctItems: 3,
        wrongItems: 1,
        isCompleted: false,
        meta: {},
      },
    ]);
    const [sql, params] = query.mock.calls[0] ?? [];
    expect(String(sql)).toMatch(/ORDER BY s\.started_at DESC, s\.id DESC/);
    expect(String(sql)).not.toMatch(/word_keys/);
    expect(params).toEqual([null, 20]);
  });

  it('keeps the chapter position of a session whose chapter is gone', async () => {
    on(SESSION_SQL, () => [
      sessionRow({ chapter_id: null, chapter_number: null, chapter_title: null }),
    ]);
    const { body } = await call('GET', '/sessions');
    expect(body.sessions[0]?.chapter).toBeUndefined();
    expect(body.sessions[0]?.chapterPosition).toBe(2);
  });

  it('filters by kind and takes up to 100', async () => {
    on(SESSION_SQL, () => []);
    await call('GET', '/sessions?kind=typing&limit=100');
    expect(query.mock.calls[0]?.[1]).toEqual(['typing', 100]);
  });

  it.each([['kind=bogus'], ['limit=0'], ['limit=101'], ['limit=ten']])(
    'answers 400 for %s',
    async (search) => {
      const { status, body } = await call('GET', `/sessions?${search}`);
      expect(status).toBe(400);
      expect(body.code).toBe('validation_failed');
    },
  );
});

describe('POST /activity-sessions', () => {
  let insertParams: unknown[] | undefined;

  beforeEach(() => {
    insertParams = undefined;
    on(/^INSERT INTO practice_sessions/, (params) => {
      insertParams = params;
      return [{ id: 31 }];
    });
    on(/^INSERT INTO practice_daily_time/, () => []);
    on(SESSION_SQL, ([id]) => [
      sessionRow({
        id,
        kind: insertParams?.[0],
        mode: insertParams?.[1],
        title: insertParams?.[2],
        book_id: null,
        chapter_id: null,
        chapter_position: null,
        active_ms: insertParams?.[5],
        is_completed: insertParams?.[10],
        ended_at: new Date('2026-11-28T08:30:00.000Z'),
        meta: JSON.parse(String(insertParams?.[11])) as unknown,
      }),
    ]);
  });

  const dailyParams = () =>
    sqlOf(txQuery, /^INSERT INTO practice_daily_time/).map(([, params]) => params);

  it('stores a finished run, capping its time at 4 h and counting it for the day', async () => {
    const { status, body } = await call('POST', '/activity-sessions', {
      kind: 'typing',
      mode: 'game',
      title: '  Word rain ',
      localDate: DAY,
      activeMs: 20_000_000,
      isCompleted: true,
      totalItems: 40,
      correctItems: 38,
      wrongItems: 2,
      meta: { wpm: 41, score: 1200 },
    });
    expect(status).toBe(201);
    expect(insertParams).toEqual([
      'typing',
      'game',
      'Word rain',
      null,
      DAY,
      14_400_000,
      40,
      0,
      38,
      2,
      true,
      '{"wpm":41,"score":1200}',
    ]);
    expect(String(sqlOf(txQuery, /^INSERT INTO practice_sessions/)[0]?.[0])).toMatch(
      /\$5::date, now\(\), \$6/,
    );
    expect(dailyParams()).toEqual([[DAY, 'typing', 14_400_000, 1]]);
    expect(body.session).toMatchObject({
      id: 31,
      kind: 'typing',
      title: 'Word rain',
      activeMs: 14_400_000,
      isCompleted: true,
      endedAt: '2026-11-28T08:30:00.000Z',
      meta: { wpm: 41, score: 1200 },
    });
  });

  it('keeps the material reference and counts no session for an unfinished run', async () => {
    await call('POST', '/activity-sessions', {
      kind: 'listening',
      mode: 'dictation',
      title: '',
      localDate: DAY,
      materialId: 12,
      activeMs: 90_000,
    });
    expect(insertParams?.slice(0, 6)).toEqual(['listening', 'dictation', '', 12, DAY, 90_000]);
    expect(insertParams?.slice(6, 11)).toEqual([0, 0, 0, 0, false]);
    expect(dailyParams()).toEqual([[DAY, 'listening', 90_000, 0]]);
  });

  it('writes no daily row for an unfinished run without time', async () => {
    await call('POST', '/activity-sessions', {
      kind: 'drill',
      mode: 'numbers',
      title: 'x',
      localDate: DAY,
    });
    expect(dailyParams()).toEqual([]);
  });

  it.each([
    ['a word-session kind', { kind: 'chapter' }],
    ['a missing mode', { mode: undefined }],
    ['a title that is not a string', { title: 5 }],
    ['a title longer than 200', { title: 'x'.repeat(201) }],
    ['a bad date', { localDate: '2026-1-1' }],
    ['active time that is not a number', { activeMs: '100' }],
    ['a bad material id', { materialId: -2 }],
  ])('answers 400 for %s', async (_label, change) => {
    const { status, body } = await call('POST', '/activity-sessions', {
      kind: 'drill',
      mode: 'numbers',
      title: 'Numbers',
      localDate: DAY,
      ...change,
    });
    expect(status).toBe(400);
    expect(body.code).toBe('validation_failed');
    expect(txQuery).not.toHaveBeenCalled();
  });
});

describe('session-queries (used by the books service)', () => {
  it('maps the per-chapter summaries of a book', async () => {
    on(/GROUP BY s\.chapter_id/, (params) => {
      expect(params).toEqual([5]);
      return [
        {
          chapter_id: 51,
          last_session_at: new Date('2026-11-20T08:00:00.000Z'),
          completed: true,
          scored_correct: 9,
          scored_wrong: 1,
          unfinished_id: 77,
          unfinished_mode: 'recall',
          unfinished_completed: 4,
          unfinished_total: 18,
        },
        {
          chapter_id: 52,
          last_session_at: new Date('2026-11-21T08:00:00.000Z'),
          completed: false,
          scored_correct: null,
          scored_wrong: null,
          unfinished_id: null,
          unfinished_mode: null,
          unfinished_completed: null,
          unfinished_total: null,
        },
      ];
    });
    const summaries = await loadChapterSessionSummaries(5);
    expect([...summaries]).toEqual([
      [
        51,
        {
          completed: true,
          lastSessionAt: '2026-11-20T08:00:00.000Z',
          lastAccuracy: 0.9,
          unfinishedSessionId: 77,
          unfinishedMode: 'recall',
          unfinishedCompleted: 4,
          unfinishedTotal: 18,
        },
      ],
      [52, { completed: false, lastSessionAt: '2026-11-21T08:00:00.000Z' }],
    ]);
  });

  it('counts only regular chapter sessions (no walkman, subset or study mode)', async () => {
    on(/GROUP BY s\.chapter_id/, () => []);
    on(/GROUP BY c\.book_id/, () => [{ book_id: 5, chapters: 3 }]);
    await loadChapterSessionSummaries(5);
    const counts = await loadCompletedChapterCounts();
    expect([...counts]).toEqual([[5, 3]]);
    for (const [sql] of query.mock.calls) {
      expect(String(sql)).toMatch(/s\.kind = 'chapter' AND s\.mode <> 'walkman'/);
      expect(String(sql)).toMatch(/NOT \(s\.meta @> '\{"subset": true\}'\)/);
      expect(String(sql)).toMatch(/NOT \(s\.meta @> '\{"studyMode": true\}'\)/);
    }
    const summarySql = String(query.mock.calls[0]?.[0]);
    expect(summarySql).toMatch(
      /FILTER \(WHERE s\.is_completed AND s\.correct_items \+ s\.wrong_items > 0\)/,
    );
    expect(summarySql).toMatch(/FILTER \(WHERE NOT s\.is_completed AND s\.ended_at IS NULL\)/);
    expect(String(query.mock.calls[1]?.[0])).toMatch(/WHERE s\.is_completed AND/);
  });

  it('ends the unfinished sessions of a book, of one chapter class or of one kind on the given client', async () => {
    const client = { query: vi.fn(() => Promise.resolve({ rows: [] })) };
    const pgClient = client as unknown as PoolClient;
    await endUnfinishedChapterSessions(5, pgClient);
    await endReplacedSessions({ kind: 'chapter', chapterId: 51, regular: false }, pgClient);
    await endReplacedSessions({ kind: 'favorites' }, pgClient);
    const calls = client.query.mock.calls as unknown as Array<[string, unknown[]]>;
    expect(calls[0]?.[0]).toMatch(
      /SET ended_at = now\(\)\s+WHERE s\.kind = 'chapter' AND s\.book_id = \$1 AND NOT s\.is_completed AND s\.ended_at IS NULL/,
    );
    expect(calls[0]?.[1]).toEqual([5]);
    expect(calls[1]?.[0]).toMatch(
      /s\.chapter_id = \$1 AND NOT s\.is_completed AND s\.ended_at IS NULL\s+AND \(s\.kind = 'chapter'/,
    );
    expect(calls[1]?.[1]).toEqual([51, false]);
    expect(calls[2]?.[0]).toMatch(
      /WHERE s\.kind = \$1 AND NOT s\.is_completed AND s\.ended_at IS NULL/,
    );
    expect(calls[2]?.[1]).toEqual(['favorites']);
    expect(query).not.toHaveBeenCalled();
  });
});
