import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleLibraryRequest } from '../../server/library-api-handler';
import { handlePracticeApiRequest } from '../../server/practice/practice-api-handler';
import type { PracticeRoute } from '../../server/practice/route-table';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: vi.fn(),
}));

// The handler concatenates the real route arrays; one of them is replaced by probe routes
// so that dispatching and error mapping can be observed without any service behind them.
vi.mock('../../server/practice/routes/books-routes', async () => {
  const { HttpError, json } = await import('../../server/http-helpers');
  const booksRoutes: PracticeRoute[] = [
    {
      method: 'GET',
      pattern: /^\/api\/practice\/__probe__\/items\/([^/]+)$/,
      handle: ({ params, url }) =>
        Promise.resolve(json({ id: params[0], q: url.searchParams.get('q') })),
    },
    {
      method: 'GET',
      pattern: /^\/api\/practice\/__probe__\/missing$/,
      handle: () => Promise.reject(new HttpError(404, 'book_not_found', '词书不存在')),
    },
    {
      method: 'POST',
      pattern: /^\/api\/practice\/__probe__\/duplicate$/,
      handle: () =>
        Promise.reject(Object.assign(new Error('duplicate key value'), { code: '23505' })),
    },
    {
      method: 'GET',
      pattern: /^\/api\/practice\/__probe__\/boom$/,
      handle: () => {
        throw new Error('boom');
      },
    },
  ];
  return { booksRoutes };
});

function request(method: string, path: string, init: RequestInit = {}): Request {
  return new Request(`http://localhost${path}`, { method, ...init });
}

const JSON_BODY: RequestInit = { body: '{}', headers: { 'Content-Type': 'application/json' } };

beforeEach(() => {
  query.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('handlePracticeApiRequest', () => {
  it.each([
    ['/api/books'],
    ['/api/books/book-1'],
    ['/api/health'],
    ['/api/vocabulary/ielts'],
    ['/api/practicex/books'],
    ['/api/practice-old/books'],
    ['/practice/books'],
    ['/'],
  ])('leaves %s to the other handlers', async (path) => {
    expect(await handlePracticeApiRequest(request('GET', path))).toBeUndefined();
    expect(query).not.toHaveBeenCalled();
  });

  it('returns undefined for a practice path no route claims', async () => {
    expect(await handlePracticeApiRequest(request('GET', '/api/practice'))).toBeUndefined();
    expect(
      await handlePracticeApiRequest(request('GET', '/api/practice/__probe__')),
    ).toBeUndefined();
    expect(
      await handlePracticeApiRequest(request('DELETE', '/api/practice/__probe__/items/1')),
    ).toBeUndefined();
  });

  it('dispatches to the matching route', async () => {
    const response = await handlePracticeApiRequest(
      request('GET', '/api/practice/__probe__/items/%E8%AF%8D?q=1'),
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ id: '词', q: '1' });
  });

  it('turns an HttpError into its status with { error, code }', async () => {
    const response = await handlePracticeApiRequest(
      request('GET', '/api/practice/__probe__/missing'),
    );
    expect(response?.status).toBe(404);
    expect(await response?.json()).toEqual({ error: '词书不存在', code: 'book_not_found' });
  });

  it('turns a unique violation into 409 conflict', async () => {
    const response = await handlePracticeApiRequest(
      request('POST', '/api/practice/__probe__/duplicate', JSON_BODY),
    );
    expect(response?.status).toBe(409);
    expect(await response?.json()).toMatchObject({ code: 'conflict' });
  });

  it.each([
    ['no body', {}],
    ['a form body', { body: new URLSearchParams({ a: '1' }) }],
    [
      'a text/plain JSON look-alike',
      { body: '{"chapterId":12}', headers: { 'Content-Type': 'text/plain' } },
    ],
  ])('rejects a POST with %s before any route runs (cross-site forms)', async (_, init) => {
    const response = await handlePracticeApiRequest(
      request('POST', '/api/practice/__probe__/duplicate', init),
    );
    expect(response?.status).toBe(415);
    expect(await response?.json()).toMatchObject({ code: 'validation_failed' });
    expect(query).not.toHaveBeenCalled();
  });

  it('accepts JSON with a charset parameter', async () => {
    const response = await handlePracticeApiRequest(
      request('POST', '/api/practice/__probe__/duplicate', {
        body: '{}',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );
    expect(response?.status).toBe(409);
  });

  it('turns any other failure into 500 internal_error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = await handlePracticeApiRequest(request('GET', '/api/practice/__probe__/boom'));
    expect(response?.status).toBe(500);
    expect(await response?.json()).toEqual({ error: 'boom', code: 'internal_error' });
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe('practice routes inside the library request handler', () => {
  it('serves practice routes', async () => {
    const response = await handleLibraryRequest(request('GET', '/api/practice/__probe__/items/7'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: '7', q: null });
  });

  it('keeps the practice error format instead of the library-wide 400', async () => {
    const response = await handleLibraryRequest(request('GET', '/api/practice/__probe__/missing'));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: '词书不存在', code: 'book_not_found' });
  });

  it('answers an unclaimed practice path with the generic 404', async () => {
    const response = await handleLibraryRequest(request('GET', '/api/practice/__probe__/nothing'));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: '接口不存在' });
  });

  it('leaves the existing routes as they were', async () => {
    query.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });
    const health = await handleLibraryRequest(request('GET', '/api/health'));
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok' });
    expect(query).toHaveBeenCalledWith('SELECT 1');

    const unknown = await handleLibraryRequest(request('GET', '/api/nothing-here'));
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ error: '接口不存在' });
  });
});
