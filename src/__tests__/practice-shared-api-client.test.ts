import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ErrorWordQuery } from 'src/models/practice';
import { ApiError, apiRequest, apiUrl, toQuery } from 'src/services/api-client';
import { PRACTICE_ERROR_CODES, practiceErrorKey } from 'src/services/practice-error';

type FetchArguments = Parameters<typeof fetch>;

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const mockFetch = (respond: (...args: FetchArguments) => Promise<Response>) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(respond);

/** The error a rejected request carries (the test fails when the request succeeds). */
const failureOf = (request: Promise<unknown>): Promise<unknown> =>
  request.then(
    () => {
      throw new Error('the request was expected to fail');
    },
    (reason: unknown) => reason,
  );

afterEach(() => {
  vi.restoreAllMocks();
});

describe('apiUrl', () => {
  it('prefixes the API base', () => {
    expect(apiUrl('/practice/books')).toBe('/api/practice/books');
  });
});

describe('toQuery', () => {
  it('gives an empty string when nothing is left', () => {
    expect(toQuery({})).toBe('');
    expect(toQuery({ q: '', page: undefined, from: null })).toBe('');
  });

  it('joins strings, numbers and booleans in member order', () => {
    expect(toQuery({ a: 1, b: 'x', c: true, d: false, e: 0 })).toBe('?a=1&b=x&c=true&d=false&e=0');
  });

  it('skips undefined, null, empty strings and numbers that are not finite', () => {
    expect(toQuery({ a: undefined, b: 'kept', c: '', d: null, e: Number.NaN, f: Infinity })).toBe(
      '?b=kept',
    );
  });

  it('skips values that are not scalars', () => {
    expect(toQuery({ list: ['a'], nested: { a: 1 }, ok: 1 })).toBe('?ok=1');
  });

  it('encodes keys and values', () => {
    expect(toQuery({ q: 'a&b=c d', 'k/y': 'é' })).toBe('?q=a%26b%3Dc%20d&k%2Fy=%C3%A9');
  });

  it('accepts the query interfaces of the contract', () => {
    const query: ErrorWordQuery = { q: 'app', minWrong: 2, mode: 'dictation', page: 1 };
    expect(toQuery(query)).toBe('?q=app&minWrong=2&mode=dictation&page=1');
  });
});

describe('apiRequest', () => {
  it('returns the parsed body of a 200 answer', async () => {
    const fetchMock = mockFetch(() => Promise.resolve(jsonResponse({ books: [{ id: 1 }] })));

    const result = await apiRequest<{ books: Array<{ id: number }> }>('/practice/books');

    expect(result).toEqual({ books: [{ id: 1 }] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/practice/books');
    expect(init?.method).toBeUndefined();
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false);
  });

  it('sends a JSON body with its content type and keeps the caller’s headers', async () => {
    const fetchMock = mockFetch(() => Promise.resolve(jsonResponse({ ok: true }, 201)));

    await apiRequest('/practice/books', {
      method: 'POST',
      body: JSON.stringify({ title: 'Mine' }),
      headers: { 'X-Trace': 'abc' },
    });

    const init = fetchMock.mock.calls[0]![1];
    const headers = new Headers(init?.headers);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"title":"Mine"}');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('X-Trace')).toBe('abc');
  });

  it('does not replace a content type the caller chose', async () => {
    const fetchMock = mockFetch(() => Promise.resolve(jsonResponse({})));

    await apiRequest('/x', {
      method: 'PUT',
      body: 'plain',
      headers: { 'content-type': 'text/plain' },
    });

    expect(new Headers(fetchMock.mock.calls[0]![1]?.headers).get('Content-Type')).toBe(
      'text/plain',
    );
  });

  it('leaves the content type of a body that is not a string to the browser', async () => {
    const fetchMock = mockFetch(() => Promise.resolve(jsonResponse({})));
    const form = new FormData();
    form.set('file', 'content');

    await apiRequest('/upload', { method: 'POST', body: form });

    expect(new Headers(fetchMock.mock.calls[0]![1]?.headers).has('Content-Type')).toBe(false);
  });

  it('returns undefined for a 204 answer', async () => {
    mockFetch(() => Promise.resolve(new Response(null, { status: 204 })));

    await expect(
      apiRequest<void>('/practice/books/1', { method: 'DELETE' }),
    ).resolves.toBeUndefined();
  });

  it('turns an error answer into an ApiError with the server’s code', async () => {
    mockFetch(() =>
      Promise.resolve(jsonResponse({ error: '词书不存在', code: 'book_not_found' }, 404)),
    );

    const error = await failureOf(apiRequest('/practice/books/9'));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      name: 'ApiError',
      message: '词书不存在',
      status: 404,
      code: 'book_not_found',
    });
  });

  it('uses the code "unknown" when the error body has none', async () => {
    mockFetch(() => Promise.resolve(jsonResponse({ error: '接口不存在' }, 404)));
    expect(await failureOf(apiRequest('/nowhere'))).toMatchObject({
      message: '接口不存在',
      status: 404,
      code: 'unknown',
    });

    mockFetch(() => Promise.resolve(jsonResponse({ error: 7, code: '' }, 400)));
    expect(await failureOf(apiRequest('/odd'))).toMatchObject({
      message: '',
      status: 400,
      code: 'unknown',
    });
  });

  it('uses the code "unknown" when the error body is not JSON', async () => {
    mockFetch(() => Promise.resolve(new Response('<html>Teapot</html>', { status: 418 })));
    expect(await failureOf(apiRequest('/practice/books'))).toMatchObject({
      message: '',
      status: 418,
      code: 'unknown',
    });

    mockFetch(() => Promise.resolve(new Response(null, { status: 500 })));
    expect(await failureOf(apiRequest('/practice/books'))).toMatchObject({
      status: 500,
      code: 'unknown',
    });
  });

  it('reports a gateway answer without a code as a network error (dev proxy, API down)', async () => {
    for (const status of [502, 503, 504]) {
      mockFetch(() => Promise.resolve(new Response('', { status })));
      expect(await failureOf(apiRequest('/practice/books'))).toMatchObject({
        status,
        code: 'network',
      });
    }
    mockFetch(() =>
      Promise.resolve(jsonResponse({ error: 'Kokoro 不可用', code: 'tts_unavailable' }, 502)),
    );
    expect(await failureOf(apiRequest('/practice/speech'))).toMatchObject({
      status: 502,
      code: 'tts_unavailable',
    });
  });

  it('reports a rejected fetch as a network error', async () => {
    mockFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    const error = await failureOf(apiRequest('/practice/books'));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ message: 'Failed to fetch', status: 0, code: 'network' });

    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    mockFetch(() => Promise.reject('offline'));
    expect(await failureOf(apiRequest('/practice/books'))).toMatchObject({
      message: 'offline',
      status: 0,
      code: 'network',
    });
  });

  it('rejects a successful answer whose body is not JSON', async () => {
    mockFetch(() => Promise.resolve(new Response('', { status: 200 })));
    expect(await failureOf(apiRequest('/practice/books'))).toMatchObject({
      status: 200,
      code: 'unknown',
    });

    mockFetch(() => Promise.resolve(new Response('{"books":', { status: 200 })));
    expect(await failureOf(apiRequest('/practice/books'))).toMatchObject({
      status: 200,
      code: 'unknown',
    });
  });

  it('reports a connection that breaks while the body is read as a network error', async () => {
    const broken = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new TypeError('terminated'));
      },
    });
    mockFetch(() => Promise.resolve(new Response(broken, { status: 200 })));

    const error = await failureOf(apiRequest('/practice/sessions/5'));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ message: 'terminated', status: 0, code: 'network' });
  });
});

describe('practiceErrorKey', () => {
  const serverCodes = [
    'validation_failed',
    'no_words',
    'too_many_words',
    'text_too_long',
    'chapter_not_translated',
    'book_not_found',
    'chapter_not_found',
    'session_not_found',
    'word_not_found',
    'material_not_found',
    'sentence_not_found',
    'task_not_found',
    'test_not_found',
    'story_not_found',
    'builtin_readonly',
    'dictionary_empty',
    'no_words_available',
    'all_mastered',
    'review_limit_reached',
    'material_changed',
    'plan_exists',
    'test_already_finished',
    'conflict',
    'internal_error',
    'not_implemented',
    'tts_unavailable',
  ];

  it('lists every code of the API error table plus the two client codes, once each', () => {
    expect([...PRACTICE_ERROR_CODES].sort()).toEqual([...serverCodes, 'network', 'unknown'].sort());
    expect(new Set(PRACTICE_ERROR_CODES).size).toBe(PRACTICE_ERROR_CODES.length);
  });

  it('maps a known code to its message key', () => {
    for (const code of PRACTICE_ERROR_CODES) {
      expect(practiceErrorKey(new ApiError('日志消息', 409, code))).toBe(
        `practice.apiErrors.${code}`,
      );
    }
    expect(practiceErrorKey(new ApiError('Failed to fetch', 0, 'network'))).toBe(
      'practice.apiErrors.network',
    );
  });

  it('maps an unknown code to the generic message', () => {
    expect(practiceErrorKey(new ApiError('?', 418, 'teapot'))).toBe('practice.apiErrors.unknown');
    expect(practiceErrorKey(new ApiError('?', 500, 'toString'))).toBe('practice.apiErrors.unknown');
    expect(practiceErrorKey(new ApiError('?', 500, ''))).toBe('practice.apiErrors.unknown');
  });

  it('maps anything that is not an ApiError to the generic message', () => {
    expect(practiceErrorKey(new Error('boom'))).toBe('practice.apiErrors.unknown');
    expect(practiceErrorKey({ code: 'book_not_found', status: 404 })).toBe(
      'practice.apiErrors.unknown',
    );
    expect(practiceErrorKey('book_not_found')).toBe('practice.apiErrors.unknown');
    expect(practiceErrorKey(null)).toBe('practice.apiErrors.unknown');
    expect(practiceErrorKey(undefined)).toBe('practice.apiErrors.unknown');
  });
});
