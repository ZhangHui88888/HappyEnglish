import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VocabTest, VocabTestRun } from 'src/models/practice-plan';
import { RELIABLE_ENTRY_SQL } from '../../server/dictionary-service';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { testsRoutes } from '../../server/practice/routes/tests-routes';
import type { StoredVocabQuestion } from '../../server/practice/vocab-test/vocab-test-questions';
import { startVocabTest } from '../../server/practice/vocab-test/vocab-test-service';
import {
  FINISH_VOCAB_TEST_SQL,
  INSERT_VOCAB_TEST_SQL,
  LIST_FINISHED_VOCAB_TESTS_SQL,
  LIST_UNFINISHED_VOCAB_TESTS_SQL,
  LOCK_VOCAB_TEST_SQL,
  SAMPLE_VOCAB_WORDS_SQL,
  SELECT_VOCAB_TEST_SQL,
} from '../../server/practice/vocab-test/vocab-test-sql';

const { query, clientQuery, withTransaction } = vi.hoisted(() => {
  const clientQuery = vi.fn();
  return {
    query: vi.fn(),
    clientQuery,
    withTransaction: vi.fn(
      (operation: (client: { query: typeof clientQuery }) => Promise<unknown>) =>
        operation({ query: clientQuery }),
    ),
  };
});
vi.mock('../../server/database', () => ({ getPool: () => ({ query }), withTransaction }));

const STARTED_AT = '2026-11-28T08:00:00.000Z';
const FINISHED_AT = '2026-11-28T08:12:30.000Z';

interface Answered {
  status: number;
  body: unknown;
}

async function call(method: string, path: string, body?: unknown): Promise<Answered> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
    init.headers = { 'content-type': 'application/json' };
  }
  const request = new Request(`http://localhost/api/practice${path}`, init);
  const response = await dispatchRoutes(testsRoutes, request).catch(practiceErrorResponse);
  if (!response) throw new Error(`no route for ${method} ${path}`);
  return { status: response.status, body: await response.json() };
}

function errorCode(answered: Answered): unknown {
  return (answered.body as { code?: unknown }).code;
}

/** 13 sampled rows per band, ordered by (band, pick) like the real statement. */
function sampleRows(bands: number, perBand = 13) {
  return Array.from({ length: bands * perBand }, (_, index) => {
    const band = Math.floor(index / perBand) + 1;
    const pick = (index % perBand) + 1;
    return {
      id: String(band * 100 + pick),
      headword: `word${band}x${pick}`,
      definition_zh: `n. 释义${band}之${pick}\nv. 别的义项`,
      band,
    };
  });
}

function testRow(overrides: Record<string, unknown> = {}) {
  return {
    id: '7',
    kind: 'reading',
    local_date: '2026-11-28',
    started_at: new Date(STARTED_AT),
    finished_at: null,
    question_count: 2,
    correct_count: 0,
    estimated_size: null,
    bands: [],
    ...overrides,
  };
}

const stored: StoredVocabQuestion[] = [
  { id: 1, entryId: 501, headword: 'alpha', band: 1, options: ['甲', '乙', '丙', '丁'], answer: 2 },
  { id: 2, entryId: 502, headword: 'beta', band: 1, options: ['戊', '己', '庚', '辛'], answer: 0 },
];

/** A small linear congruential generator: a replayable random source. */
function lcg(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

beforeEach(() => {
  query.mockReset();
  clientQuery.mockReset();
  withTransaction.mockClear();
});

describe('POST /vocab-tests', () => {
  it('samples, stores the questions with the key and answers without it', async () => {
    const rows = sampleRows(2);
    query.mockResolvedValueOnce({ rows }).mockResolvedValueOnce({ rows: [testRow()] });

    const answered = await call('POST', '/vocab-tests', {
      kind: 'reading',
      localDate: '2026-11-28',
    });

    expect(answered.status).toBe(201);
    const run = answered.body as VocabTestRun;
    expect(run.test).toEqual({
      id: 7,
      kind: 'reading',
      localDate: '2026-11-28',
      startedAt: STARTED_AT,
      questionCount: 2,
      correctCount: 0,
      bands: [],
    });
    expect(query.mock.calls[0]).toEqual([SAMPLE_VOCAB_WORDS_SQL, [1000, 20000, 13]]);
    const [insertSql, insertParams] = query.mock.calls[1] as [string, unknown[]];
    expect(insertSql).toBe(INSERT_VOCAB_TEST_SQL);
    expect(insertParams.slice(0, 3)).toEqual(['reading', '2026-11-28', 6]);

    const saved = JSON.parse(insertParams[3] as string) as StoredVocabQuestion[];
    const meanings = new Map(
      rows.map((row) => [Number(row.id), row.definition_zh.split('\n')[0]?.slice('n. '.length)]),
    );
    expect(run.questions).toHaveLength(6);
    for (const [index, question] of run.questions.entries()) {
      const key = saved[index];
      expect(question).toEqual({ id: index + 1, headword: key?.headword, options: key?.options });
      expect(key?.options[key.answer]).toBe(meanings.get(key?.entryId ?? 0));
      expect((key?.entryId ?? 0) % 100).toBeLessThanOrEqual(3);
    }
    expect(JSON.stringify(answered.body)).not.toMatch(/"answer"|"band"|"entryId"/);
  });

  it('builds the same test from the same sample and random source', async () => {
    for (let run = 0; run < 2; run += 1) {
      query.mockResolvedValueOnce({ rows: sampleRows(3) });
      query.mockResolvedValueOnce({ rows: [testRow()] });
    }
    const input = { kind: 'listening' as const, localDate: '2026-11-28' };
    const first = await startVocabTest(input, lcg(11));
    const second = await startVocabTest(input, lcg(11));
    expect(second).toEqual(first);
    expect(query.mock.calls[3]?.[1]).toEqual(query.mock.calls[1]?.[1]);
  });

  it('samples the reliable single-word population with one statement', () => {
    expect(SAMPLE_VOCAB_WORDS_SQL).toContain(RELIABLE_ENTRY_SQL);
    expect(SAMPLE_VOCAB_WORDS_SQL).toContain("e.headword ~ '^[a-z]+$'");
    expect(SAMPLE_VOCAB_WORDS_SQL).toContain('PARTITION BY band ORDER BY random()');
  });

  // The rule runs inside PostgreSQL, which tests never reach: both cases (`run` with `0:run` kept,
  // `beaded` with `0:bead` dropped) and the edge cases are executed on the scratch database (report
  // §6.2). This pins the predicate so that a return to the blanket "no 0: at all" filter fails here.
  it('drops an entry whose 0: lemma is another word and keeps one whose 0: points to itself', () => {
    const condition = SAMPLE_VOCAB_WORDS_SQL.replace(/\s+/g, ' ');
    expect(condition).toContain(
      "replace('/' || replace(lower(COALESCE(e.exchange->>'raw', '')), '/', '//') || '/', " +
        "'/0:' || e.normalized_headword || '/', '/') !~ '/0:[^/]'",
    );
    expect(condition).not.toContain("!~ '(^|/)0:'");
  });

  it.each([
    ['an empty dictionary', []],
    ['too few words for four options', sampleRows(1, 3)],
  ])('answers 409 dictionary_empty for %s', async (_, rows) => {
    query.mockResolvedValueOnce({ rows });
    const answered = await call('POST', '/vocab-tests', {
      kind: 'reading',
      localDate: '2026-11-28',
    });
    expect(answered.status).toBe(409);
    expect(errorCode(answered)).toBe('dictionary_empty');
    expect(query).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ kind: 'writing', localDate: '2026-11-28' }],
    [{ kind: 'reading', localDate: '2026-02-30' }],
    [{ kind: 'reading' }],
    [{ localDate: '2026-11-28' }],
    ['not json'],
    [[]],
  ])('rejects %j with 400 validation_failed', async (body) => {
    const answered = await call('POST', '/vocab-tests', body);
    expect(answered.status).toBe(400);
    expect(errorCode(answered)).toBe('validation_failed');
    expect(query).not.toHaveBeenCalled();
  });
});

describe('GET /vocab-tests/:id', () => {
  it('returns an unfinished test with its questions but without the key', async () => {
    query.mockResolvedValueOnce({ rows: [{ ...testRow(), questions: stored }] });
    const answered = await call('GET', '/vocab-tests/7');
    expect(answered.status).toBe(200);
    expect(query.mock.calls[0]).toEqual([SELECT_VOCAB_TEST_SQL, [7]]);
    expect((answered.body as VocabTestRun).questions).toEqual([
      { id: 1, headword: 'alpha', options: ['甲', '乙', '丙', '丁'] },
      { id: 2, headword: 'beta', options: ['戊', '己', '庚', '辛'] },
    ]);
  });

  it('returns no questions once the test is finished', async () => {
    const finished = testRow({
      finished_at: new Date(FINISHED_AT),
      correct_count: 1,
      estimated_size: 500,
      bands: [{ band: 1, asked: 2, correct: 1 }, { band: 'x' }],
      questions: stored,
    });
    query.mockResolvedValueOnce({ rows: [finished] });
    const answered = await call('GET', '/vocab-tests/7');
    expect(answered.body).toEqual({
      test: {
        id: 7,
        kind: 'reading',
        localDate: '2026-11-28',
        startedAt: STARTED_AT,
        finishedAt: FINISHED_AT,
        questionCount: 2,
        correctCount: 1,
        estimatedSize: 500,
        bands: [{ band: 1, asked: 2, correct: 1 }],
      },
      questions: [],
    });
  });

  it('answers 404 test_not_found for an unknown id', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    const answered = await call('GET', '/vocab-tests/404');
    expect(answered.status).toBe(404);
    expect(errorCode(answered)).toBe('test_not_found');
  });

  it('rejects an id beyond the safe integer range', async () => {
    const answered = await call('GET', '/vocab-tests/12345678901234567');
    expect(answered.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it('leaves paths it does not own to the other routes', async () => {
    for (const [method, path] of [
      ['GET', '/vocab-tests/abc'],
      ['GET', '/vocab-tests/7/finish'],
      ['PUT', '/vocab-tests/7'],
      ['DELETE', '/vocab-tests'],
    ] as const) {
      const request = new Request(`http://localhost/api/practice${path}`, { method });
      expect(await dispatchRoutes(testsRoutes, request)).toBeUndefined();
    }
  });
});

describe('POST /vocab-tests/:id/finish', () => {
  it('scores inside a locked transaction and returns the result with the missed words', async () => {
    const result = testRow({
      finished_at: new Date(FINISHED_AT),
      correct_count: 1,
      estimated_size: 500,
      bands: [{ band: 1, asked: 2, correct: 1 }],
    });
    clientQuery
      .mockResolvedValueOnce({ rows: [{ finished: false, questions: stored }] })
      .mockResolvedValueOnce({ rows: [result] });

    const answered = await call('POST', '/vocab-tests/7/finish', {
      answers: [
        { questionId: 1, optionIndex: 2 },
        { questionId: 1, optionIndex: 0 },
        { questionId: 2, optionIndex: null },
        { questionId: 42, optionIndex: 1 },
      ],
    });

    expect(answered.status).toBe(200);
    expect(withTransaction).toHaveBeenCalledTimes(1);
    expect(clientQuery.mock.calls[0]).toEqual([LOCK_VOCAB_TEST_SQL, [7]]);
    expect(clientQuery.mock.calls[1]).toEqual([
      FINISH_VOCAB_TEST_SQL,
      [7, 1, 500, JSON.stringify([{ band: 1, asked: 2, correct: 1 }])],
    ]);
    const body = answered.body as { test: VocabTest; missed: unknown };
    expect(body.test.finishedAt).toBe(FINISHED_AT);
    expect(body.test.estimatedSize).toBe(500);
    expect(body.missed).toEqual([{ headword: 'beta', meaning: '戊' }]);
  });

  it('treats a missing optionIndex as "I don\'t know"', async () => {
    clientQuery
      .mockResolvedValueOnce({ rows: [{ finished: false, questions: stored }] })
      .mockResolvedValueOnce({ rows: [testRow({ finished_at: new Date(FINISHED_AT) })] });
    const answered = await call('POST', '/vocab-tests/7/finish', { answers: [{ questionId: 1 }] });
    expect(answered.status).toBe(200);
    expect(clientQuery.mock.calls[1]?.[1]).toEqual([
      7,
      0,
      0,
      JSON.stringify([{ band: 1, asked: 2, correct: 0 }]),
    ]);
  });

  it('answers 404 test_not_found for an unknown id', async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    const answered = await call('POST', '/vocab-tests/9/finish', { answers: [] });
    expect(answered.status).toBe(404);
    expect(errorCode(answered)).toBe('test_not_found');
    expect(clientQuery).toHaveBeenCalledTimes(1);
  });

  it('answers 409 test_already_finished and changes nothing', async () => {
    clientQuery.mockResolvedValueOnce({ rows: [{ finished: true, questions: stored }] });
    const answered = await call('POST', '/vocab-tests/7/finish', { answers: [] });
    expect(answered.status).toBe(409);
    expect(errorCode(answered)).toBe('test_already_finished');
    expect(clientQuery).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{}],
    [{ answers: 'all' }],
    [{ answers: [null] }],
    [{ answers: [[1, 2]] }],
    [{ answers: [{ questionId: 'one', optionIndex: 0 }] }],
    [{ answers: [{ optionIndex: 0 }] }],
    [{ answers: [{ questionId: 1, optionIndex: 4 }] }],
    [{ answers: [{ questionId: 1, optionIndex: -1 }] }],
    [{ answers: [{ questionId: 1, optionIndex: 1.5 }] }],
    [{ answers: Array.from({ length: 501 }, () => ({ questionId: 1, optionIndex: 0 })) }],
  ])('rejects %j with 400 validation_failed', async (body) => {
    const answered = await call('POST', '/vocab-tests/7/finish', body);
    expect(answered.status).toBe(400);
    expect(errorCode(answered)).toBe('validation_failed');
    expect(withTransaction).not.toHaveBeenCalled();
  });
});

describe('GET /vocab-tests', () => {
  const rows = [
    testRow({ id: '9', finished_at: new Date(FINISHED_AT), estimated_size: 0 }),
    testRow({ id: '8', started_at: '2026-11-27T21:00:00Z', finished_at: FINISHED_AT }),
  ];

  it('lists finished tests newest first by default', async () => {
    query.mockResolvedValueOnce({ rows });
    const answered = await call('GET', '/vocab-tests');
    expect(answered.status).toBe(200);
    expect(query.mock.calls[0]).toEqual([LIST_FINISHED_VOCAB_TESTS_SQL, [20, null]]);
    const { tests } = answered.body as { tests: VocabTest[] };
    expect(tests.map((test) => test.id)).toEqual([9, 8]);
    expect(tests[0]?.estimatedSize).toBe(0);
    expect(tests[1]).toEqual({
      id: 8,
      kind: 'reading',
      localDate: '2026-11-28',
      startedAt: '2026-11-27T21:00:00.000Z',
      finishedAt: FINISHED_AT,
      questionCount: 2,
      correctCount: 0,
      bands: [],
    });
  });

  it.each([
    ['?unfinished=1&limit=5', LIST_UNFINISHED_VOCAB_TESTS_SQL, 5, null],
    ['?unfinished=0', LIST_FINISHED_VOCAB_TESTS_SQL, 20, null],
    ['?limit=100&unfinished=', LIST_FINISHED_VOCAB_TESTS_SQL, 100, null],
    ['?kind=reading', LIST_FINISHED_VOCAB_TESTS_SQL, 20, 'reading'],
    ['?kind=listening&unfinished=1', LIST_UNFINISHED_VOCAB_TESTS_SQL, 20, 'listening'],
    ['?kind=', LIST_FINISHED_VOCAB_TESTS_SQL, 20, null],
  ])('%s → the matching list, limit and kind', async (search, sql, limit, kind) => {
    query.mockResolvedValueOnce({ rows: [] });
    const answered = await call('GET', `/vocab-tests${search}`);
    expect(answered.body).toEqual({ tests: [] });
    expect(query.mock.calls[0]).toEqual([sql, [limit, kind]]);
    expect(sql).toContain('($2::text IS NULL OR kind = $2)');
  });

  it.each([
    '?limit=0',
    '?limit=101',
    '?limit=ten',
    '?unfinished=yes',
    '?unfinished=constructor',
    '?kind=speaking',
    '?kind=Reading',
  ])('rejects %s with 400 validation_failed', async (search) => {
    const answered = await call('GET', `/vocab-tests${search}`);
    expect(answered.status).toBe(400);
    expect(errorCode(answered)).toBe('validation_failed');
    expect(query).not.toHaveBeenCalled();
  });
});
