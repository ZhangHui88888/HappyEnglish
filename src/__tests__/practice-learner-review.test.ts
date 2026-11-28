import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { wordsRoutes } from '../../server/practice/routes/words-routes';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: vi.fn(),
}));
vi.mock('../../server/practice/books/word-payload', () => ({
  buildLearnerWordItems: vi.fn(),
  loadWordSourcesByKeys: vi.fn(),
}));

function callOf(mock: Mock, index = 0): { text: string; values: unknown[] } {
  const [text, values] = mock.mock.calls[index] ?? [];
  return { text: String(text), values: (values ?? []) as unknown[] };
}

async function send(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const init: RequestInit = {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
  const request = new Request(`http://localhost/api/practice${path}`, init);
  const response = await dispatchRoutes(wordsRoutes, request).catch(practiceErrorResponse);
  if (!response) throw new Error(`no route for ${method} ${path}`);
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

function expectValidationError(response: { status: number; body: Record<string, unknown> }) {
  expect(response.status).toBe(400);
  expect(response.body.code).toBe('validation_failed');
  expect(query).not.toHaveBeenCalled();
}

beforeEach(() => {
  query.mockReset();
});

describe('GET /words/states', () => {
  it('answers one state per distinct normalised key, zero states for unknown words', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          word_key: 'abandon',
          is_favorite: false,
          is_mastered: true,
          in_error_book: false,
          in_review: false,
          correct_count: 4,
          wrong_count: 1,
          streak: 3,
          review_due_date: '2026-12-20',
        },
      ],
    });
    const response = await send('GET', '/words/states?keys=Abandon,abandon,,o%E2%80%99clock');
    expect(response).toEqual({
      status: 200,
      body: {
        states: [
          {
            wordKey: 'abandon',
            isFavorite: false,
            isMastered: true,
            inErrorBook: false,
            inReview: false,
            correctCount: 4,
            wrongCount: 1,
            streak: 3,
          },
          {
            wordKey: "o'clock",
            isFavorite: false,
            isMastered: false,
            inErrorBook: false,
            inReview: false,
            correctCount: 0,
            wrongCount: 0,
            streak: 0,
          },
        ],
      },
    });
    expect(callOf(query).values).toEqual([['abandon', "o'clock"]]);
  });

  it('answers an empty list without a query when no key is given', async () => {
    expect(await send('GET', '/words/states')).toEqual({ status: 200, body: { states: [] } });
    expect(await send('GET', '/words/states?keys=,,')).toEqual({
      status: 200,
      body: { states: [] },
    });
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects more than 200 keys', async () => {
    const keys = Array.from({ length: 201 }, (_, index) => `w${index}`).join(',');
    expectValidationError(await send('GET', `/words/states?keys=${keys}`));
  });
});

describe('GET /review/summary', () => {
  it('reports the next due date and today’s remaining budget when nothing is due', async () => {
    query.mockResolvedValueOnce({
      rows: [{ in_review: 12, due_now: 0, next_due_date: '2026-12-02', reviewed_today: 40 }],
    });
    const response = await send('GET', '/review/summary?localDate=2026-11-28&dailyLimit=30');
    expect(response).toEqual({
      status: 200,
      body: {
        inReview: 12,
        dueNow: 0,
        reviewedToday: 40,
        remainingToday: 0,
        nextDueDate: '2026-12-02',
      },
    });
    const { text, values } = callOf(query);
    expect(values).toEqual(['2026-11-28']);
    expect(text).toContain(
      'count(*) FILTER (WHERE lw.in_review AND lw.review_due_date <= $1::date)',
    );
    expect(text).toContain(
      'min(lw.review_due_date) FILTER (WHERE lw.in_review AND lw.review_due_date > $1::date)',
    );
    expect(text).toContain('count(DISTINCT a.word_key)::int');
    expect(text).toContain(
      "WHERE s.kind = 'review' AND a.word_outcome IS NOT NULL AND a.local_date = $1::date",
    );
  });

  it('omits the next due date while words are due and defaults the daily limit to 100', async () => {
    query.mockResolvedValueOnce({
      rows: [{ in_review: 30, due_now: 8, next_due_date: '2026-11-30', reviewed_today: 25 }],
    });
    const response = await send('GET', '/review/summary?localDate=2026-11-28');
    expect(response.body).toEqual({
      inReview: 30,
      dueNow: 8,
      reviewedToday: 25,
      remainingToday: 75,
    });
  });

  it('omits the next due date when nothing is in review', async () => {
    query.mockResolvedValueOnce({
      rows: [{ in_review: 0, due_now: 0, next_due_date: null, reviewed_today: 0 }],
    });
    const response = await send('GET', '/review/summary?localDate=2026-11-28&dailyLimit=10');
    expect(response.body).toEqual({ inReview: 0, dueNow: 0, reviewedToday: 0, remainingToday: 10 });
  });

  it.each([
    [''],
    ['?localDate=2026-13-01'],
    ['?localDate=2026-11-28&dailyLimit=9'],
    ['?localDate=2026-11-28&dailyLimit=501'],
    ['?localDate=2026-11-28&dailyLimit=ten'],
  ])('rejects %s with 400 validation_failed', async (search) => {
    expectValidationError(await send('GET', `/review/summary${search}`));
  });
});

describe('POST /review/clear', () => {
  it('takes every word out of review and reports how many', async () => {
    query.mockResolvedValueOnce({ rows: [], rowCount: 5 });
    expect(await send('POST', '/review/clear')).toEqual({ status: 200, body: { cleared: 5 } });
    expect(callOf(query).text).toBe(
      'UPDATE learner_words SET in_review = FALSE, updated_at = now() WHERE in_review',
    );
  });
});

describe('GET /words/mastered-entry-ids', () => {
  it('answers the dictionary ids of mastered words as numbers', async () => {
    query.mockResolvedValueOnce({ rows: [{ entry_id: '2689' }, { entry_id: '2899' }] });
    expect(await send('GET', '/words/mastered-entry-ids')).toEqual({
      status: 200,
      body: { entryIds: [2689, 2899] },
    });
    const { text } = callOf(query);
    expect(text).toContain('SELECT DISTINCT COALESCE(lw.entry_id, e.id) AS entry_id');
    expect(text).toMatch(
      /WHERE lw\.is_mastered AND COALESCE\(lw\.entry_id, e\.id\) IS NOT NULL\s+ORDER BY entry_id/,
    );
  });

  it('includes mastered words saved without an entry id that the dictionary knows now', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await send('GET', '/words/mastered-entry-ids');
    expect(callOf(query).text).toContain(
      'LEFT JOIN dictionary_entries e ON lw.entry_id IS NULL AND e.normalized_headword = lw.word_key',
    );
  });
});

describe('POST /words/mastered-entry-ids/import', () => {
  it('upserts the known ids in one statement and reports the changed rows', async () => {
    query.mockResolvedValueOnce({ rows: [], rowCount: 2 });
    const response = await send('POST', '/words/mastered-entry-ids/import', {
      entryIds: [2689, 2689, 2899, 999999999],
    });
    expect(response).toEqual({ status: 200, body: { imported: 2 } });
    const { text, values } = callOf(query);
    expect(values).toEqual([[2689, 2689, 2899, 999999999]]);
    expect(text).toContain('FROM (SELECT DISTINCT id FROM unnest($1::bigint[]) AS ids(id)) ids');
    expect(text).toContain('JOIN dictionary_entries e ON e.id = ids.id');
    expect(text).toContain('ON CONFLICT (word_key) DO UPDATE');
    expect(text).toContain('SET is_mastered = TRUE, mastered_at = now(), in_review = FALSE');
    expect(text).toContain('entry_id = COALESCE(learner_words.entry_id, EXCLUDED.entry_id)');
    expect(text).toContain('WHERE NOT learner_words.is_mastered');
  });

  it('imports nothing for an empty list', async () => {
    expect(await send('POST', '/words/mastered-entry-ids/import', { entryIds: [] })).toEqual({
      status: 200,
      body: { imported: 0 },
    });
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ['no entryIds', {}],
    ['a string', { entryIds: '2689' }],
    ['id 0', { entryIds: [2689, 0] }],
    ['a fraction', { entryIds: [1.5] }],
    ['a non-number', { entryIds: ['x'] }],
    ['20 001 ids', { entryIds: Array.from({ length: 20_001 }, (_, index) => index + 1) }],
  ])('rejects %s with 400 validation_failed', async (_case, body) => {
    expectValidationError(await send('POST', '/words/mastered-entry-ids/import', body));
  });
});

describe('words routes', () => {
  it.each([
    ['DELETE', '/words/errors'],
    ['GET', '/words/errors/remove'],
    ['POST', '/words/favorites'],
    ['GET', '/words/favorite'],
    ['GET', '/words/mastery/bulk'],
    ['GET', '/review/clear'],
    ['GET', '/words/errors/'],
  ])('leave %s %s to other handlers', async (method, path) => {
    const request = new Request(`http://localhost/api/practice${path}`, { method });
    expect(await dispatchRoutes(wordsRoutes, request)).toBeUndefined();
  });
});
