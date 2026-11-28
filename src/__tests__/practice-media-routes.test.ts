import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { mediaRoutes } from '../../server/practice/routes/media-routes';

const { query, hasAudioFile, generateSpeech, saveAudio, audioFileResponse } = vi.hoisted(() => ({
  query: vi.fn(),
  hasAudioFile: vi.fn<(relativePath: string) => Promise<boolean>>(),
  generateSpeech: vi.fn(),
  saveAudio: vi.fn<(relativePath: string, audio: Uint8Array) => Promise<string>>(),
  audioFileResponse: vi.fn<(request: Request, relativePath: string) => Promise<Response>>(),
}));
vi.mock('../../server/database', () => ({ getPool: () => ({ query }), withTransaction: vi.fn() }));
vi.mock('../../server/tts-client', () => ({ generateSpeech }));
vi.mock('../../server/audio-storage', () => ({ hasAudioFile, saveAudio, audioFileResponse }));

const UPSERT = expect.stringContaining('INSERT INTO word_examples');

function send(method: string, path: string, body?: unknown): Promise<Response | undefined> {
  const init: RequestInit = {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
  return dispatchRoutes(
    mediaRoutes,
    new Request(`http://localhost/api/practice${path}`, init),
  ).catch(practiceErrorResponse);
}

async function expectError(
  response: Response | undefined,
  status: number,
  code: string,
): Promise<void> {
  expect(response?.status).toBe(status);
  expect(await response?.json()).toMatchObject({ code });
}

function example(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    wordKey: 'look',
    en: 'She looked up at the sky.',
    zh: '她抬头看天。',
    source: 'ai',
    ...overrides,
  };
}

/** The dictionary lookup answers 'look' with its inflections; the upsert reports its row count. */
function mockDatabase(): void {
  query.mockImplementation((sql: string, params?: unknown[]) => {
    if (sql.includes('dictionary_forms')) {
      const keys = (params?.[0] ?? []) as string[];
      return Promise.resolve({
        rows: keys.includes('look')
          ? [{ word_key: 'look', entry_id: '42', headword: 'look', forms: ['looked', 'looks'] }]
          : [],
      });
    }
    return Promise.resolve({ rows: [], rowCount: ((params?.[0] ?? []) as string[]).length });
  });
}

function upsertParams(): unknown[] | undefined {
  return query.mock.calls.find(([sql]) => (sql as string).includes('INSERT INTO'))?.[1] as
    | unknown[]
    | undefined;
}

beforeEach(() => {
  query.mockReset();
  hasAudioFile.mockReset().mockResolvedValue(false);
  generateSpeech.mockReset().mockResolvedValue({ audio: Uint8Array.from([7]), timestamps: [] });
  saveAudio.mockReset().mockImplementation((relativePath) => Promise.resolve(relativePath));
  audioFileResponse
    .mockReset()
    .mockImplementation(() =>
      Promise.resolve(new Response('mp3', { headers: { 'content-type': 'audio/mpeg' } })),
    );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PUT /api/practice/examples', () => {
  it('stores an item whose match occurs in en, as written there', async () => {
    mockDatabase();
    const response = await send('PUT', '/examples', {
      examples: [example({ en: 'Looked at twice.', match: 'looked' })],
    });
    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ saved: 1, skipped: 0 });
    expect(upsertParams()).toEqual([
      ['look'],
      ['Looked at twice.'],
      ['她抬头看天。'],
      ['Looked'],
      ['ai'],
    ]);
    // A given match needs no dictionary lookup.
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('finds the first whole-word hit of the headword or an inflection when match is omitted', async () => {
    mockDatabase();
    const response = await send('PUT', '/examples', {
      examples: [example({ en: 'He looks, then looked again.' })],
    });
    expect(await response?.json()).toEqual({ saved: 1, skipped: 0 });
    expect(upsertParams()?.[3]).toEqual(['looks']);
  });

  it('skips items without a hit and items whose match is missing from en', async () => {
    mockDatabase();
    const response = await send('PUT', '/examples', {
      examples: [
        example({ en: 'Nothing relevant here.' }),
        example({ en: 'Outlook is not look-alike.', wordKey: 'outlookish' }),
        example({ match: 'gazed' }),
        example({ source: 'user', en: 'Look out!' }),
      ],
    });
    expect(await response?.json()).toEqual({ saved: 1, skipped: 3 });
    expect(upsertParams()).toEqual([['look'], ['Look out!'], ['她抬头看天。'], ['Look'], ['user']]);
  });

  it('uses the bare word key for a word outside the dictionary', async () => {
    mockDatabase();
    const response = await send('PUT', '/examples', {
      examples: [example({ wordKey: 'Zorbing', en: 'We went zorbing yesterday.', zh: '' })],
    });
    expect(await response?.json()).toEqual({ saved: 1, skipped: 0 });
    expect(upsertParams()).toEqual([
      ['zorbing'],
      ['We went zorbing yesterday.'],
      [''],
      ['zorbing'],
      ['ai'],
    ]);
  });

  it('keeps the last item of a repeated (word key, source) pair', async () => {
    mockDatabase();
    const response = await send('PUT', '/examples', {
      examples: [
        example({ en: 'Look here.' }),
        example({ en: 'Look there.' }),
        example({ en: 'Look anywhere.', source: 'user' }),
      ],
    });
    expect(await response?.json()).toEqual({ saved: 2, skipped: 1 });
    expect(upsertParams()?.[1]).toEqual(['Look there.', 'Look anywhere.']);
  });

  it('does not write when every item is skipped', async () => {
    mockDatabase();
    const response = await send('PUT', '/examples', {
      examples: [example({ en: 'Nothing relevant here.' })],
    });
    expect(await response?.json()).toEqual({ saved: 0, skipped: 1 });
    expect(query).not.toHaveBeenCalledWith(UPSERT, expect.anything());
  });

  it('accepts an empty list without touching the database', async () => {
    const response = await send('PUT', '/examples', { examples: [] });
    expect(await response?.json()).toEqual({ saved: 0, skipped: 0 });
    expect(query).not.toHaveBeenCalled();
  });

  it('defaults a missing zh to an empty string', async () => {
    mockDatabase();
    const withoutZh = { wordKey: 'look', en: 'Look up.', source: 'ai' };
    await send('PUT', '/examples', { examples: [withoutZh] });
    expect(upsertParams()?.[2]).toEqual(['']);
  });

  it('accepts 300 characters in en and zh', async () => {
    mockDatabase();
    const en = `Look ${'a'.repeat(295)}`;
    const response = await send('PUT', '/examples', {
      examples: [example({ en, zh: '中'.repeat(300) })],
    });
    expect(await response?.json()).toEqual({ saved: 1, skipped: 0 });
  });

  it.each([
    ['examples is not an array', { examples: 'x' }],
    ['more than 100 items', { examples: Array.from({ length: 101 }, () => example()) }],
    ['an item that is not an object', { examples: ['look'] }],
    ['an unknown source', { examples: [example({ source: 'web' })] }],
    ['a missing source', { examples: [example({ source: undefined })] }],
    ['an empty word key', { examples: [example({ wordKey: '  ' })] }],
    ['a missing en', { examples: [example({ en: undefined })] }],
    ['en longer than 300', { examples: [example({ en: `Look ${'a'.repeat(296)}` })] }],
    ['zh longer than 300', { examples: [example({ zh: '中'.repeat(301) })] }],
    ['match longer than 300', { examples: [example({ match: 'a'.repeat(301) })] }],
    ['zh that is not a string', { examples: [example({ zh: 3 })] }],
  ])('rejects %s with 400 validation_failed', async (_case, body) => {
    await expectError(await send('PUT', '/examples', body), 400, 'validation_failed');
    expect(query).not.toHaveBeenCalled();
  });
});

describe('GET /api/practice/examples/missing', () => {
  it('lists the word keys of the chapter without any example', async () => {
    query.mockResolvedValueOnce({ rows: [{ word_keys: ['zeal', 'apple'] }] });
    const response = await send('GET', '/examples/missing?chapterId=12');
    expect(await response?.json()).toEqual({ wordKeys: ['zeal', 'apple'] });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('word_book_items'), [12]);
  });

  it('answers an empty list for a chapter whose words all have examples', async () => {
    query.mockResolvedValueOnce({ rows: [{ word_keys: [] }] });
    expect(await (await send('GET', '/examples/missing?chapterId=12'))?.json()).toEqual({
      wordKeys: [],
    });
  });

  it('answers 404 chapter_not_found for an unknown chapter', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await expectError(
      await send('GET', '/examples/missing?chapterId=99'),
      404,
      'chapter_not_found',
    );
  });

  it.each([[''], ['?chapterId='], ['?chapterId=abc'], ['?chapterId=1.5']])(
    'rejects the query %j with 400',
    async (search) => {
      await expectError(await send('GET', `/examples/missing${search}`), 400, 'validation_failed');
    },
  );
});

describe('GET /api/practice/speech', () => {
  const hash = createHash('sha256').update('speech-v1:en-US:af_sarah:0.88:give up').digest('hex');

  it('answers with audioFileResponse for the cache file of the normalised text', async () => {
    const response = await send(
      'GET',
      '/speech?text=%E2%80%9Cgive%20%20up%E2%80%9D&accent=en-US&v=1',
    );
    expect(response?.status).toBe(200);
    expect(response?.headers.get('content-type')).toBe('audio/mpeg');
    expect(generateSpeech).toHaveBeenCalledWith('give up', 'af_sarah', 0.88);
    expect(audioFileResponse).toHaveBeenCalledWith(
      expect.any(Request),
      `practice-speech/en-US/${hash}.mp3`,
    );
  });

  it('serves a cached file without synthesising', async () => {
    hasAudioFile.mockResolvedValue(true);
    await send('GET', '/speech?text=give%20up&accent=en-US');
    expect(generateSpeech).not.toHaveBeenCalled();
    expect(audioFileResponse).toHaveBeenCalledTimes(1);
  });

  it.each([['?text=hello'], ['?text=hello&accent=en-AU'], ['?text=hello&accent=']])(
    'rejects the accent of %j with 400',
    async (search) => {
      await expectError(await send('GET', `/speech${search}`), 400, 'validation_failed');
      expect(generateSpeech).not.toHaveBeenCalled();
    },
  );

  it.each([['?accent=en-GB'], ['?text=&accent=en-GB'], ['?text=%E2%80%A6%3F&accent=en-GB']])(
    'rejects the text of %j with 400',
    async (search) => {
      await expectError(await send('GET', `/speech${search}`), 400, 'validation_failed');
    },
  );

  it('rejects a text longer than 300 characters with 400', async () => {
    await expectError(
      await send('GET', `/speech?text=${'a'.repeat(301)}&accent=en-GB`),
      400,
      'validation_failed',
    );
  });

  it('answers 502 tts_unavailable when Kokoro fails', async () => {
    generateSpeech.mockRejectedValueOnce(new Error('fetch failed'));
    await expectError(await send('GET', '/speech?text=hello&accent=en-GB'), 502, 'tts_unavailable');
    expect(audioFileResponse).not.toHaveBeenCalled();
  });

  it('only claims GET', async () => {
    expect(await send('POST', '/speech?text=hello&accent=en-GB')).toBeUndefined();
  });
});
