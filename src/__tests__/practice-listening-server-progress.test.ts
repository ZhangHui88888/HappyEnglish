import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { HttpError } from '../../server/http-helpers';
import type { SentenceRow } from '../../server/practice/listening/listening-rows';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { listeningRoutes } from '../../server/practice/routes/listening-routes';

const { query, getSpeechAudioPath, audioFileResponse } = vi.hoisted(() => ({
  query: vi.fn(),
  getSpeechAudioPath: vi.fn(),
  audioFileResponse: vi.fn(),
}));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: vi.fn(),
}));
vi.mock('../../server/chapter-content-loader', () => ({ loadChapterParagraphs: vi.fn() }));
vi.mock('../../server/practice/media/speech-service', () => ({ getSpeechAudioPath }));
vi.mock('../../server/audio-storage', () => ({ audioFileResponse }));

type Body = Record<string, unknown>;

async function dispatch(method: string, path: string, body?: unknown): Promise<Response> {
  const init: RequestInit = {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
  const request = new Request(`http://localhost/api/practice/listening${path}`, init);
  const response = await dispatchRoutes(listeningRoutes, request).catch(practiceErrorResponse);
  if (!response) throw new Error(`no route for ${method} ${path}`);
  return response;
}

async function send(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Body }> {
  const response = await dispatch(method, path, body);
  return { status: response.status, body: (await response.json()) as Body };
}

function callOf(mock: Mock, index: number): { text: string; values: unknown[] } {
  const [text, values] = mock.mock.calls[index] ?? [];
  return { text: String(text), values: (values ?? []) as unknown[] };
}

function rows(...items: unknown[]): { rows: unknown[]; rowCount: number } {
  return { rows: items, rowCount: items.length };
}

function sentenceRow(overrides: Partial<SentenceRow> = {}): SentenceRow {
  return {
    id: 31,
    ordinal: 2,
    text_en: 'Jiang Chen swallowed hard.',
    text_zh: '江晨咽了口唾沫。',
    paragraph_key: 'p1',
    rating: null,
    dictation_attempts: 1,
    dictation_best: 0.5,
    dictation_last: 0.5,
    last_input: 'jiang chen swalowed hard',
    in_error_book: true,
    ...overrides,
  };
}

const TARGET = {
  text_en: 'Jiang Chen swallowed hard.',
  material_texts: ['Then Jiang Chen left the room.', 'Jiang Chen swallowed hard.'],
};

beforeEach(() => {
  query.mockReset();
  getSpeechAudioPath.mockReset();
  audioFileResponse.mockReset();
});

describe('PUT /listening/sentences/:id/rating', () => {
  it('stores the rating, touches the material and returns the sentence', async () => {
    query.mockResolvedValueOnce(rows({ ...sentenceRow({ rating: 'fuzzy' }), material_id: '7' }));
    const response = await send('PUT', '/sentences/31/rating', { rating: 'fuzzy' });
    expect(response.status).toBe(200);
    expect(response.body.sentence).toEqual({
      id: 31,
      ordinal: 2,
      textEn: 'Jiang Chen swallowed hard.',
      textZh: '江晨咽了口唾沫。',
      paragraphKey: 'p1',
      rating: 'fuzzy',
      dictationAttempts: 1,
      dictationBest: 0.5,
      dictationLast: 0.5,
      lastInput: 'jiang chen swalowed hard',
      inErrorBook: true,
    });
    const { text, values } = callOf(query, 0);
    expect(values).toEqual([31, 'fuzzy']);
    expect(text).toContain('SET last_studied_at = now()');
  });

  it('answers 404 sentence_not_found and 400 for an unknown rating', async () => {
    query.mockResolvedValueOnce(rows());
    expect(await send('PUT', '/sentences/99/rating', { rating: 'lost' })).toMatchObject({
      status: 404,
      body: { code: 'sentence_not_found' },
    });
    const invalid = await send('PUT', '/sentences/31/rating', { rating: 'great' });
    expect(invalid).toMatchObject({ status: 400, body: { code: 'validation_failed' } });
    expect(query).toHaveBeenCalledTimes(1);
  });
});

describe('PUT /listening/sentences/:id/dictation', () => {
  it('diffs on the server with the names of the whole material and stores the accuracy', async () => {
    query.mockResolvedValueOnce(rows(TARGET)).mockResolvedValueOnce(rows(sentenceRow()));
    const response = await send('PUT', '/sentences/31/dictation', {
      input: '  jiang chen swalowed hard ',
      localDate: '2026-11-28',
    });
    expect(response.status).toBe(200);
    expect(response.body.diff).toEqual({
      tokens: [
        { text: 'Jiang', status: 'given' },
        { text: 'Chen', status: 'given' },
        { text: 'swalowed', status: 'wrong', expected: 'swallowed' },
        { text: 'hard', status: 'match' },
      ],
      matched: 1,
      total: 2,
      accuracy: 0.5,
    });
    expect(callOf(query, 0).values).toEqual([31]);
    const update = callOf(query, 1);
    expect(update.values).toEqual([31, 0.5, 'jiang chen swalowed hard', '2026-11-28', false]);
    expect(update.text).toContain('in_error_book = $2::real < 1');
    expect(update.text).toContain('SET last_studied_at = now()');
    expect(response.body.sentence).toMatchObject({ id: 31, dictationLast: 0.5, inErrorBook: true });
  });

  it('stores accuracy 1 when the answer is accepted but still returns the real diff', async () => {
    query
      .mockResolvedValueOnce(rows(TARGET))
      .mockResolvedValueOnce(
        rows(sentenceRow({ dictation_best: 1, dictation_last: 1, in_error_book: false })),
      );
    const response = await send('PUT', '/sentences/31/dictation', {
      input: 'jiang chen swalowed hard',
      localDate: '2026-11-28',
      accept: true,
    });
    expect(callOf(query, 1).values).toEqual([
      31,
      1,
      'jiang chen swalowed hard',
      '2026-11-28',
      true,
    ]);
    expect(callOf(query, 1).text).toContain('WHEN $5::boolean AND s.dictation_attempts > 0 THEN 0');
    expect((response.body.diff as Body).accuracy).toBe(0.5);
    expect(response.body.sentence).toMatchObject({ dictationLast: 1, inErrorBook: false });
  });

  it('accepts an empty input as an attempt that found nothing', async () => {
    query.mockResolvedValueOnce(rows(TARGET)).mockResolvedValueOnce(rows(sentenceRow()));
    const response = await send('PUT', '/sentences/31/dictation', {
      input: '',
      localDate: '2026-11-28',
    });
    expect((response.body.diff as Body).accuracy).toBe(0);
    expect(callOf(query, 1).values[1]).toBe(0);
  });

  it('answers 404 for an unknown sentence, before or during the update', async () => {
    query.mockResolvedValueOnce(rows());
    expect(
      (await send('PUT', '/sentences/9/dictation', { input: 'x', localDate: '2026-11-28' })).body
        .code,
    ).toBe('sentence_not_found');
    expect(query).toHaveBeenCalledTimes(1);
    query.mockResolvedValueOnce(rows(TARGET)).mockResolvedValueOnce(rows());
    expect(
      (await send('PUT', '/sentences/9/dictation', { input: 'x', localDate: '2026-11-28' })).status,
    ).toBe(404);
  });

  it.each([
    ['an input that is not a string', { input: 3, localDate: '2026-11-28' }],
    ['a missing local date', { input: 'x' }],
    ['an impossible local date', { input: 'x', localDate: '2026-02-30' }],
    ['an accept flag that is not a boolean', { input: 'x', localDate: '2026-11-28', accept: 1 }],
    ['an input over 1000 characters', { input: 'a'.repeat(1001), localDate: '2026-11-28' }],
  ])('rejects %s with validation_failed', async (_case, body) => {
    const response = await send('PUT', '/sentences/31/dictation', body);
    expect(response).toMatchObject({ status: 400, body: { code: 'validation_failed' } });
    expect(query).not.toHaveBeenCalled();
  });
});

describe('GET /listening/sentences/:id/audio', () => {
  it('speaks the sentence through the speech service in the requested accent', async () => {
    query.mockResolvedValueOnce(rows({ text_en: 'Jiang Chen swallowed hard.' }));
    getSpeechAudioPath.mockResolvedValueOnce('practice-speech/en-US/abc.mp3');
    audioFileResponse.mockResolvedValueOnce(
      new Response('mp3', { headers: { 'content-type': 'audio/mpeg' } }),
    );
    const response = await dispatch('GET', '/sentences/31/audio?accent=en-US&v=1');
    expect(response.headers.get('content-type')).toBe('audio/mpeg');
    expect(await response.text()).toBe('mp3');
    expect(getSpeechAudioPath).toHaveBeenCalledWith('Jiang Chen swallowed hard.', 'en-US');
    const [request, path] = audioFileResponse.mock.calls[0] ?? [];
    expect(request).toBeInstanceOf(Request);
    expect(path).toBe('practice-speech/en-US/abc.mp3');
  });

  it('rejects a missing or unknown accent and answers 404 for an unknown sentence', async () => {
    expect((await send('GET', '/sentences/31/audio')).body.code).toBe('validation_failed');
    expect((await send('GET', '/sentences/31/audio?accent=fr-FR')).status).toBe(400);
    query.mockResolvedValueOnce(rows());
    expect((await send('GET', '/sentences/9/audio?accent=en-GB')).body.code).toBe(
      'sentence_not_found',
    );
    expect(getSpeechAudioPath).not.toHaveBeenCalled();
  });

  it('passes on tts_unavailable from the speech service', async () => {
    query.mockResolvedValueOnce(rows({ text_en: 'Hello there.' }));
    getSpeechAudioPath.mockRejectedValueOnce(
      new HttpError(502, 'tts_unavailable', 'Kokoro 不可用'),
    );
    const response = await send('GET', '/sentences/31/audio?accent=en-GB');
    expect(response).toMatchObject({ status: 502, body: { code: 'tts_unavailable' } });
    expect(audioFileResponse).not.toHaveBeenCalled();
  });
});

describe('GET /listening/errors', () => {
  it('pages the sentence mistakes, newest dictation first, with the material title', async () => {
    query
      .mockResolvedValueOnce(
        rows({
          ...sentenceRow(),
          material_id: 7,
          material_title: '第一章',
          dictated_at: new Date('2026-11-28T09:00:00Z'),
          dictated_date: '2026-11-28',
        }),
      )
      .mockResolvedValueOnce(rows({ total: 11 }));
    const response = await send('GET', '/errors?page=2&pageSize=10');
    expect(response.body).toEqual({
      items: [
        {
          id: 31,
          ordinal: 2,
          textEn: 'Jiang Chen swallowed hard.',
          textZh: '江晨咽了口唾沫。',
          paragraphKey: 'p1',
          dictationAttempts: 1,
          dictationBest: 0.5,
          dictationLast: 0.5,
          lastInput: 'jiang chen swalowed hard',
          inErrorBook: true,
          materialId: 7,
          materialTitle: '第一章',
          dictatedAt: '2026-11-28T09:00:00.000Z',
          dictatedDate: '2026-11-28',
        },
      ],
      total: 11,
      page: 2,
      pageSize: 10,
    });
    const { text, values } = callOf(query, 0);
    expect(text).toContain('ORDER BY s.dictated_at DESC, s.id');
    expect(values).toEqual([10, 10]);
  });

  it('defaults to the first page of 50 and rejects a page size over 200', async () => {
    query.mockResolvedValueOnce(rows()).mockResolvedValueOnce(rows({ total: 0 }));
    expect((await send('GET', '/errors')).body).toEqual({
      items: [],
      total: 0,
      page: 1,
      pageSize: 50,
    });
    expect(callOf(query, 0).values).toEqual([50, 0]);
    expect((await send('GET', '/errors?pageSize=500')).status).toBe(400);
  });
});

describe('POST /listening/errors/remove', () => {
  it('takes the sentences out of the mistake book and reports how many changed', async () => {
    query.mockResolvedValueOnce({ rows: [], rowCount: 2 });
    expect((await send('POST', '/errors/remove', { sentenceIds: [31, 32, 33] })).body).toEqual({
      removed: 2,
    });
    expect(callOf(query, 0).values).toEqual([[31, 32, 33]]);
    expect(callOf(query, 0).text).toContain('in_error_book = FALSE');
  });

  it('answers 0 without touching the database for an empty list', async () => {
    expect((await send('POST', '/errors/remove', { sentenceIds: [] })).body).toEqual({
      removed: 0,
    });
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ['a missing list', {}],
    ['an id that is not a number', { sentenceIds: ['x'] }],
    ['a non-positive id', { sentenceIds: [0] }],
    ['more than 500 ids', { sentenceIds: Array.from({ length: 501 }, (_, index) => index + 1) }],
  ])('rejects %s with validation_failed', async (_case, body) => {
    expect((await send('POST', '/errors/remove', body)).body.code).toBe('validation_failed');
  });
});
