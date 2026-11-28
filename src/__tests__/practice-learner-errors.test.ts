import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { LearnerWordItem } from 'src/models/practice';
import { HttpError } from '../../server/http-helpers';
import { LEARNER_DEFINITION_SQL } from '../../server/practice/books/word-payload-meaning';
import { errorWordFilter, findErrorWordKeys } from '../../server/practice/learner/error-words';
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

const ERROR_ORDER = 'ORDER BY lw.last_wrong_at DESC, lw.word_key';

function callOf(mock: Mock, index = 0): { text: string; values: unknown[] } {
  const [text, values] = mock.mock.calls[index] ?? [];
  return { text: String(text), values: (values ?? []) as unknown[] };
}

async function send(
  method: string,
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

function item(wordKey: string): LearnerWordItem {
  return {
    wordKey,
    headword: wordKey,
    definition: '',
    state: {
      wordKey,
      isFavorite: false,
      isMastered: false,
      inErrorBook: true,
      inReview: true,
      correctCount: 0,
      wrongCount: 1,
      streak: 0,
    },
  };
}

beforeEach(() => {
  query.mockReset();
  buildLearnerWordItems.mockReset();
  buildLearnerWordItems.mockImplementation((keys: string[]) => Promise.resolve(keys.map(item)));
});

describe('GET /words/errors', () => {
  it('pages the mistake book newest first and lets the books module build the items', async () => {
    query.mockResolvedValueOnce({ rows: [{ total: 3, keys: ['beta', 'alpha'] }] });
    const response = await send('GET', '/words/errors');
    expect(response).toEqual({
      status: 200,
      body: { items: [item('beta'), item('alpha')], total: 3, page: 1, pageSize: 50 },
    });
    expect(buildLearnerWordItems).toHaveBeenCalledWith(['beta', 'alpha']);
    const { text, values } = callOf(query);
    expect(text).toContain('SELECT count(*)::int FROM learner_words lw WHERE lw.in_error_book)');
    expect(text).toContain(`${ERROR_ORDER} LIMIT $1::int OFFSET $2::int) AS keys`);
    expect(values).toEqual([50, 0]);
  });

  it('turns page and pageSize into LIMIT / OFFSET', async () => {
    query.mockResolvedValueOnce({ rows: [{ total: 45, keys: ['k41'] }] });
    const response = await send('GET', '/words/errors?page=3&pageSize=20');
    expect(response.body).toMatchObject({ total: 45, page: 3, pageSize: 20 });
    expect(callOf(query).values).toEqual([20, 40]);
  });

  it('answers a page past the end with the total and no items', async () => {
    query.mockResolvedValueOnce({ rows: [{ total: 3, keys: [] }] });
    const response = await send('GET', '/words/errors?page=9');
    expect(response.body).toEqual({ items: [], total: 3, page: 9, pageSize: 50 });
    expect(buildLearnerWordItems).not.toHaveBeenCalled();
  });

  it('applies every filter as a bound parameter, in a fixed order', async () => {
    query.mockResolvedValueOnce({ rows: [{ total: 0, keys: [] }] });
    await send(
      'GET',
      '/words/errors?q=O%E2%80%99Cl%25&bookId=4&chapterId=9&mode=recall&minWrong=2&from=2026-11-01&to=2026-11-28',
    );
    const { text, values } = callOf(query);
    expect(values).toEqual([
      "%o'cl\\%%",
      '%O’Cl\\%%',
      4,
      9,
      'recall',
      2,
      '2026-11-01',
      '2026-11-28',
      50,
      0,
    ]);
    expect(text).toContain(
      `(lw.word_key LIKE $1::text OR ${LEARNER_DEFINITION_SQL} ILIKE $2::text)`,
    );
    expect(text).toContain(
      'EXISTS (SELECT 1 FROM word_book_items wbi WHERE wbi.book_id = $3::bigint AND wbi.word_key = lw.word_key)',
    );
    expect(text).toContain(
      'EXISTS (SELECT 1 FROM word_book_items wbi WHERE wbi.chapter_id = $4::bigint AND wbi.word_key = lw.word_key)',
    );
    expect(text).toContain('lw.last_wrong_mode = $5::text');
    expect(text).toContain('lw.wrong_count >= $6::int');
    expect(text).toContain('lw.last_wrong_date >= $7::date');
    expect(text).toContain('lw.last_wrong_date <= $8::date');
    expect(text).toContain('LIMIT $9::int OFFSET $10::int');
  });

  it('returns a random sample as page 1 and keeps the total of matching rows', async () => {
    query.mockResolvedValueOnce({ rows: [{ total: 240, keys: ['x', 'y'] }] });
    const response = await send('GET', '/words/errors?sample=5&page=4&mode=dictation');
    expect(response.body).toEqual({
      items: [item('x'), item('y')],
      total: 240,
      page: 1,
      pageSize: 5,
    });
    const { text, values } = callOf(query);
    expect(text).toContain('ORDER BY random() LIMIT $2::int OFFSET $3::int');
    expect(values).toEqual(['dictation', 5, 0]);
  });

  it.each([
    ['mode=walkman'],
    ['bookId=abc'],
    ['bookId=0'],
    ['chapterId=-3'],
    ['minWrong=-1'],
    ['from=2026-02-30'],
    ['to=28.11.2026'],
    ['sample=0'],
    ['sample=101'],
    ['page=0'],
    ['pageSize=201'],
    [`q=${'a'.repeat(101)}`],
  ])('rejects %s with 400 validation_failed before touching the database', async (search) => {
    const response = await send('GET', `/words/errors?${search}`);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('validation_failed');
    expect(query).not.toHaveBeenCalled();
  });

  it('ignores empty filter values', async () => {
    query.mockResolvedValueOnce({ rows: [{ total: 0, keys: [] }] });
    await send('GET', '/words/errors?q=%20%20&bookId=&mode=&from=');
    expect(callOf(query).values).toEqual([50, 0]);
  });
});

describe('POST /words/errors/remove', () => {
  it('normalises and de-duplicates the keys and reports how many words left the book', async () => {
    query.mockResolvedValueOnce({ rows: [], rowCount: 2 });
    const response = await send('POST', '/words/errors/remove', {
      wordKeys: ['Abandon', 'abandon', ' ', 'o’clock'],
    });
    expect(response).toEqual({ status: 200, body: { removed: 2 } });
    const { text, values } = callOf(query);
    expect(text).toContain('SET in_error_book = FALSE');
    expect(text).toContain('WHERE in_error_book AND word_key = ANY($1::text[])');
    expect(values).toEqual([['abandon', "o'clock"]]);
  });

  it('removes nothing for an empty list', async () => {
    expect(await send('POST', '/words/errors/remove', { wordKeys: [] })).toEqual({
      status: 200,
      body: { removed: 0 },
    });
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ['no wordKeys', {}],
    ['a string', { wordKeys: 'abandon' }],
    ['numbers', { wordKeys: [1, 2] }],
    ['501 keys', { wordKeys: Array.from({ length: 501 }, (_, index) => `w${index}`) }],
  ])('rejects %s with 400', async (_case, body) => {
    const response = await send('POST', '/words/errors/remove', body);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('validation_failed');
  });

  it('rejects a body that is not JSON', async () => {
    const request = new Request('http://localhost/api/practice/words/errors/remove', {
      method: 'POST',
      body: 'wordKeys=a',
    });
    const response = await dispatchRoutes(wordsRoutes, request).catch(practiceErrorResponse);
    expect(response?.status).toBe(400);
  });
});

describe('findErrorWordKeys', () => {
  it('uses the filter of GET /words/errors, ignores paging and sampling, and caps the rows', async () => {
    query.mockResolvedValueOnce({ rows: [{ word_key: 'beta' }, { word_key: 'alpha' }] });
    const keys = await findErrorWordKeys(
      { bookId: 3, mode: 'dictation', page: 2, pageSize: 10, sample: 5 },
      200,
    );
    expect(keys).toEqual(['beta', 'alpha']);
    const { text, values } = callOf(query);
    const where = errorWordFilter({ bookId: 3, mode: 'dictation' }).conditions.join(' AND ');
    expect(text).toContain(`WHERE ${where}`);
    expect(text).toContain(`${ERROR_ORDER} LIMIT $3::int`);
    expect(values).toEqual([3, 'dictation', 200]);
  });

  it('accepts filter values that arrive as strings and rounds the limit down', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await findErrorWordKeys({ minWrong: '2' as unknown as number }, 12.7);
    expect(callOf(query).values).toEqual([2, 12]);
  });

  it('returns nothing for a limit below 1', async () => {
    expect(await findErrorWordKeys({}, 0)).toEqual([]);
    expect(await findErrorWordKeys({}, Number.NaN)).toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ['an invalid date', { from: 'yesterday' }],
    ['an invalid mode', { mode: 'walkman' }],
    ['null', null],
    ['an array', []],
    ['a string', 'errors'],
  ])('rejects a filter that is %s with validation_failed', async (_case, filter) => {
    const failure = await findErrorWordKeys(filter as never, 10).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(HttpError);
    expect((failure as HttpError).code).toBe('validation_failed');
    expect(query).not.toHaveBeenCalled();
  });
});

describe('errorWordFilter', () => {
  it('always limits to the mistake book and adds nothing for an empty filter', () => {
    expect(errorWordFilter({})).toEqual({ conditions: ['lw.in_error_book'], values: [] });
  });
});
