import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { LearnerWordItem } from 'src/models/practice';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { wordsRoutes } from '../../server/practice/routes/words-routes';

const { query, buildLearnerWordItems } = vi.hoisted(() => ({
  query: vi.fn(),
  buildLearnerWordItems: vi.fn(),
}));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: vi.fn(),
}));
vi.mock('../../server/practice/books/word-payload', () => ({
  buildLearnerWordItems,
  loadWordSourcesByKeys: vi.fn(),
}));

function callOf(mock: Mock, index = 0): { text: string; values: unknown[] } {
  const [text, values] = mock.mock.calls[index] ?? [];
  return { text: String(text), values: (values ?? []) as unknown[] };
}

async function get(path: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const request = new Request(`http://localhost/api/practice${path}`);
  const response = await dispatchRoutes(wordsRoutes, request).catch(practiceErrorResponse);
  if (!response) throw new Error(`no route for ${path}`);
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

function item(wordKey: string): LearnerWordItem {
  return {
    wordKey,
    headword: wordKey,
    definition: '释义',
    state: {
      wordKey,
      isFavorite: true,
      isMastered: false,
      inErrorBook: false,
      inReview: false,
      correctCount: 0,
      wrongCount: 0,
      streak: 0,
    },
  };
}

beforeEach(() => {
  query.mockReset();
  buildLearnerWordItems.mockReset();
  buildLearnerWordItems.mockImplementation((keys: string[]) => Promise.resolve(keys.map(item)));
});

describe('GET /words/favorites', () => {
  it('pages the saved words, newest first', async () => {
    query.mockResolvedValueOnce({ rows: [{ total: 2, keys: ['cat', 'abandon'] }] });
    const response = await get('/words/favorites?page=2&pageSize=1');
    expect(response).toEqual({
      status: 200,
      body: { items: [item('cat'), item('abandon')], total: 2, page: 2, pageSize: 1 },
    });
    const { text, values } = callOf(query);
    expect(text).toContain('FROM learner_words lw WHERE lw.is_favorite');
    expect(text).toContain(
      'ORDER BY lw.favorited_at DESC, lw.word_key LIMIT $1::int OFFSET $2::int',
    );
    expect(values).toEqual([1, 1]);
  });

  it('searches the headword and the shown definition', async () => {
    query.mockResolvedValueOnce({ rows: [{ total: 0, keys: [] }] });
    const response = await get('/words/favorites?q=%E6%94%BE%E5%BC%83');
    expect(response.body).toEqual({ items: [], total: 0, page: 1, pageSize: 50 });
    const { text, values } = callOf(query);
    expect(text).toContain('lw.is_favorite AND (lw.word_key LIKE $1::text OR');
    expect(values).toEqual(['%放弃%', '%放弃%', 50, 0]);
  });

  it('rejects a search text longer than 100 characters', async () => {
    const response = await get(`/words/favorites?q=${'x'.repeat(101)}`);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('validation_failed');
    expect(query).not.toHaveBeenCalled();
  });
});

describe('GET /words/mastery', () => {
  it('lists long-term words by mastered_at and adds the counts of both levels', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 7, keys: ['abandon'] }] })
      .mockResolvedValueOnce({ rows: [{ mastered: 7, familiar: 3 }] });
    const response = await get('/words/mastery?level=mastered');
    expect(response).toEqual({
      status: 200,
      body: {
        items: [item('abandon')],
        total: 7,
        page: 1,
        pageSize: 50,
        counts: { mastered: 7, familiar: 3 },
      },
    });
    const page = callOf(query, 0);
    expect(page.text).toContain('FROM learner_words lw WHERE lw.is_mastered)');
    expect(page.text).toContain('ORDER BY lw.mastered_at DESC, lw.word_key LIMIT');
    const counts = callOf(query, 1);
    expect(counts.text).toContain('count(*) FILTER (WHERE lw.is_mastered)::int AS mastered');
    expect(counts.text).toContain(
      'count(*) FILTER (WHERE NOT lw.is_mastered AND lw.streak >= 2)::int AS familiar',
    );
    expect(counts.values).toEqual([]);
  });

  it('lists short-term words (not mastered, streak >= 2) by last_seen_at, nulls last', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 1, keys: ['cat'] }] })
      .mockResolvedValueOnce({ rows: [{ mastered: 0, familiar: 1 }] });
    const response = await get('/words/mastery?level=familiar&q=cat&pageSize=10');
    expect(response.body).toMatchObject({
      total: 1,
      pageSize: 10,
      counts: { mastered: 0, familiar: 1 },
    });
    const page = callOf(query, 0);
    expect(page.text).toContain(
      'WHERE NOT lw.is_mastered AND lw.streak >= 2 AND (lw.word_key LIKE',
    );
    expect(page.text).toContain('ORDER BY lw.last_seen_at DESC NULLS LAST, lw.word_key LIMIT');
    expect(page.values).toEqual(['%cat%', '%cat%', 10, 0]);
    // The level counts are the tab badges: the search text does not narrow them.
    expect(callOf(query, 1).values).toEqual([]);
  });

  it('counts 0 when pg returns no row', async () => {
    query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [] });
    const response = await get('/words/mastery?level=mastered');
    expect(response.body).toEqual({
      items: [],
      total: 0,
      page: 1,
      pageSize: 50,
      counts: { mastered: 0, familiar: 0 },
    });
  });

  it.each([[''], ['?level=known'], ['?level=MASTERED'], ['?level=mastered&page=x']])(
    'rejects %s with 400 validation_failed',
    async (search) => {
      const response = await get(`/words/mastery${search}`);
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('validation_failed');
      expect(query).not.toHaveBeenCalled();
    },
  );
});
