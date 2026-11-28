import { describe, expect, it } from 'vitest';
import { HttpError, json } from '../../server/http-helpers';
import {
  dispatchRoutes,
  practiceErrorResponse,
  type PracticeRoute,
  type PracticeRouteContext,
} from '../../server/practice/route-table';

const BASE = 'http://localhost';

function request(method: string, path: string): Request {
  return new Request(`${BASE}${path}`, { method });
}

/** A route that answers with its own name and the params it was given. */
function echoRoute(method: PracticeRoute['method'], pattern: RegExp, name: string): PracticeRoute {
  return {
    method,
    pattern,
    handle: ({ params }) => Promise.resolve(json({ name, params })),
  };
}

const routes: PracticeRoute[] = [
  echoRoute('GET', /^\/api\/practice\/books$/, 'listBooks'),
  echoRoute('POST', /^\/api\/practice\/books$/, 'createBook'),
  echoRoute('GET', /^\/api\/practice\/books\/(\d+)$/, 'getBook'),
  echoRoute('GET', /^\/api\/practice\/books\/(\d+)\/chapters\/(\d+)\/words$/, 'chapterWords'),
  echoRoute('GET', /^\/api\/practice\/books\/([^/]+)$/, 'neverReachedForNumbers'),
  echoRoute('DELETE', /^\/api\/practice\/plan\/generated\/([^/]+)$/, 'deletePlan'),
  echoRoute('GET', /^\/api\/practice\/stats(?:\/(\w+))?$/, 'stats'),
];

async function dispatched(method: string, path: string): Promise<unknown> {
  const response = await dispatchRoutes(routes, request(method, path));
  return response ? await response.json() : undefined;
}

describe('dispatchRoutes', () => {
  it('picks the route whose method and pattern both match', async () => {
    expect(await dispatched('GET', '/api/practice/books')).toEqual({
      name: 'listBooks',
      params: [],
    });
    expect(await dispatched('POST', '/api/practice/books')).toEqual({
      name: 'createBook',
      params: [],
    });
  });

  it('passes the capture groups as params', async () => {
    expect(await dispatched('GET', '/api/practice/books/12')).toEqual({
      name: 'getBook',
      params: ['12'],
    });
    expect(await dispatched('GET', '/api/practice/books/12/chapters/345/words?options=1')).toEqual({
      name: 'chapterWords',
      params: ['12', '345'],
    });
  });

  it('uses the first matching route when several match', async () => {
    expect(await dispatched('GET', '/api/practice/books/7')).toMatchObject({ name: 'getBook' });
    expect(await dispatched('GET', '/api/practice/books/abc')).toMatchObject({
      name: 'neverReachedForNumbers',
    });
  });

  it('URL-decodes params', async () => {
    const path = `/api/practice/plan/generated/${encodeURIComponent('计划 a/b?c')}`;
    expect(await dispatched('DELETE', path)).toEqual({
      name: 'deletePlan',
      params: ['计划 a/b?c'],
    });
  });

  it('gives an empty string for an optional group that did not take part', async () => {
    expect(await dispatched('GET', '/api/practice/stats')).toEqual({ name: 'stats', params: [''] });
    expect(await dispatched('GET', '/api/practice/stats/overview')).toEqual({
      name: 'stats',
      params: ['overview'],
    });
  });

  it('returns undefined when no route matches', async () => {
    expect(await dispatchRoutes(routes, request('GET', '/api/practice/unknown'))).toBeUndefined();
    expect(await dispatchRoutes(routes, request('GET', '/api/practice/books/'))).toBeUndefined();
    expect(await dispatchRoutes(routes, request('PUT', '/api/practice/books'))).toBeUndefined();
    expect(await dispatchRoutes(routes, request('GET', '/api/books'))).toBeUndefined();
    expect(await dispatchRoutes([], request('GET', '/api/practice/books'))).toBeUndefined();
  });

  it('hands the request and the parsed URL to the handler', async () => {
    const seen: PracticeRouteContext[] = [];
    const route: PracticeRoute = {
      method: 'GET',
      pattern: /^\/api\/practice\/words\/states$/,
      handle: (context) => {
        seen.push(context);
        return Promise.resolve(json({ ok: true }));
      },
    };
    const incoming = request('GET', '/api/practice/words/states?keys=a,b');
    await dispatchRoutes([route], incoming);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.request).toBe(incoming);
    expect(seen[0]?.url.searchParams.get('keys')).toBe('a,b');
    expect(seen[0]?.params).toEqual([]);
  });

  it('keeps matching a pattern that carries the g flag', async () => {
    const globalRoute = echoRoute('GET', /^\/api\/practice\/stories\/(\d+)$/g, 'story');
    for (const id of ['1', '22', '333']) {
      const response = await dispatchRoutes(
        [globalRoute],
        request('GET', `/api/practice/stories/${id}`),
      );
      expect(await response?.json()).toEqual({ name: 'story', params: [id] });
    }
  });

  it('rejects a param with broken percent-encoding as validation_failed', async () => {
    const error: unknown = await dispatchRoutes(
      routes,
      request('DELETE', '/api/practice/plan/generated/%E0%A4%A'),
    ).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 400, code: 'validation_failed' });
  });

  it('lets handler errors through so the caller can map them', async () => {
    const failing: PracticeRoute[] = [
      {
        method: 'GET',
        pattern: /^\/api\/practice\/books\/(\d+)$/,
        handle: () => Promise.reject(new HttpError(404, 'book_not_found', '词书不存在')),
      },
      {
        method: 'DELETE',
        pattern: /^\/api\/practice\/books\/(\d+)$/,
        handle: () => {
          throw new HttpError(409, 'builtin_readonly', '内置词书不能删除');
        },
      },
    ];
    await expect(
      dispatchRoutes(failing, request('GET', '/api/practice/books/9')),
    ).rejects.toMatchObject({ status: 404, code: 'book_not_found' });

    const mapped = await dispatchRoutes(failing, request('DELETE', '/api/practice/books/9')).catch(
      practiceErrorResponse,
    );
    expect(mapped?.status).toBe(409);
    expect(await mapped?.json()).toEqual({ error: '内置词书不能删除', code: 'builtin_readonly' });
  });
});
