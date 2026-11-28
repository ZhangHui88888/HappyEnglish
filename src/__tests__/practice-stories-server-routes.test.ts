import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { HttpError } from '../../server/http-helpers';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { storiesRoutes } from '../../server/practice/routes/stories-routes';

const SENTENCE_MAX = PRACTICE_LIMITS.storySentenceLength;

const { poolQuery, clientQuery, release, createListeningMaterial } = vi.hoisted(() => ({
  poolQuery: vi.fn(),
  clientQuery: vi.fn(),
  release: vi.fn(),
  createListeningMaterial: vi.fn(),
}));

vi.mock('../../server/database', () => {
  const client = { query: clientQuery, release };
  return {
    getPool: () => ({ query: poolQuery, connect: () => Promise.resolve(client) }),
    // Same contract as the real helper: one client, BEGIN, then COMMIT or ROLLBACK, release.
    withTransaction: async <T>(operation: (transactionClient: unknown) => Promise<T>) => {
      await clientQuery('BEGIN');
      try {
        const result = await operation(client);
        await clientQuery('COMMIT');
        return result;
      } catch (error) {
        await clientQuery('ROLLBACK');
        throw error;
      } finally {
        release();
      }
    },
  };
});

vi.mock('../../server/practice/listening/listening-service', () => ({
  createListeningMaterial,
}));

const createdAt = '2026-11-28T09:30:00.000Z';
const sentences = [
  { en: 'The harbor was quiet that night.', zh: '那天夜里港口很安静。' },
  { en: 'A lantern swung above the water.', zh: '一盏灯笼在水面上方摇晃。' },
];

function storyRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '7',
    title: 'The Harbor',
    words: ['harbor', 'lantern'],
    sentences,
    model_name: 'Test Model',
    material_id: '12',
    created_at: new Date(createdAt),
    ...overrides,
  };
}

const storyBody = {
  id: 7,
  title: 'The Harbor',
  words: ['harbor', 'lantern'],
  sentences,
  modelName: 'Test Model',
  materialId: 12,
  createdAt,
};

const validInput = {
  title: 'The Harbor',
  words: ['harbor', 'lantern'],
  sentences,
  modelName: 'Test Model',
};

function call(method: string, path: string, body?: unknown): Promise<Response | undefined> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
    init.headers = { 'content-type': 'application/json' };
  }
  return dispatchRoutes(
    storiesRoutes,
    new Request(`http://localhost/api/practice${path}`, init),
  ).catch(practiceErrorResponse);
}

/** SQL run on the transaction client, whitespace collapsed. */
function clientStatements(): string[] {
  return clientQuery.mock.calls.map(([sql]) => String(sql).replace(/\s+/g, ' ').trim());
}

function respondToClient(rowsFor: (sql: string) => Record<string, unknown>[]): void {
  clientQuery.mockImplementation((sql: string) => {
    const rows = rowsFor(sql);
    return Promise.resolve({ rows, rowCount: rows.length });
  });
}

beforeEach(() => {
  poolQuery.mockReset();
  clientQuery.mockReset();
  release.mockReset();
  createListeningMaterial.mockReset();
  clientQuery.mockResolvedValue({ rows: [], rowCount: 0 });
});

describe('POST /api/practice/stories', () => {
  it('stores the story and its story listening material in one transaction', async () => {
    createListeningMaterial.mockResolvedValue({ id: 12, sentenceCount: 2 });
    respondToClient((sql) => (sql.startsWith('INSERT INTO practice_stories') ? [storyRow()] : []));

    const response = await call('POST', '/stories', validInput);

    expect(response?.status).toBe(201);
    expect(await response?.json()).toEqual({ story: storyBody });
    expect(createListeningMaterial).toHaveBeenCalledTimes(1);
    expect(createListeningMaterial).toHaveBeenCalledWith(
      { sourceType: 'story', title: 'The Harbor', sentences },
      expect.objectContaining({ query: clientQuery }),
    );
    expect(clientStatements()).toEqual([
      'BEGIN',
      expect.stringContaining('INSERT INTO practice_stories'),
      'COMMIT',
    ]);
    expect(clientQuery.mock.calls[1]?.[1]).toEqual([
      'The Harbor',
      ['harbor', 'lantern'],
      JSON.stringify(sentences),
      'Test Model',
      12,
    ]);
    expect(release).toHaveBeenCalledTimes(1);
    expect(poolQuery).not.toHaveBeenCalled();
  });

  it('stores trimmed values, drops repeated words and defaults zh and modelName', async () => {
    createListeningMaterial.mockResolvedValue({ id: 3, sentenceCount: 1 });
    respondToClient((sql) =>
      sql.startsWith('INSERT') ? [storyRow({ material_id: '3', model_name: '' })] : [],
    );

    const response = await call('POST', '/stories', {
      title: '  The Harbor  ',
      words: [' harbor ', 'Harbor', 'lantern', 'HARBOR'],
      sentences: [{ en: '  The harbor was quiet.  ' }],
    });

    expect(response?.status).toBe(201);
    const params = clientQuery.mock.calls[1]?.[1] as unknown[];
    expect(params).toEqual([
      'The Harbor',
      ['harbor', 'lantern'],
      JSON.stringify([{ en: 'The harbor was quiet.', zh: '' }]),
      '',
      3,
    ]);
    expect(createListeningMaterial.mock.calls[0]?.[0]).toEqual({
      sourceType: 'story',
      title: 'The Harbor',
      sentences: [{ en: 'The harbor was quiet.', zh: '' }],
    });
  });

  it('rolls back and stores nothing when the listening material cannot be created', async () => {
    createListeningMaterial.mockRejectedValue(new Error('material insert failed'));

    const response = await call('POST', '/stories', validInput);

    expect(response?.status).toBe(500);
    expect(await response?.json()).toMatchObject({ code: 'internal_error' });
    expect(clientStatements()).toEqual(['BEGIN', 'ROLLBACK']);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('keeps the status and code of an HttpError raised by the listening service', async () => {
    createListeningMaterial.mockRejectedValue(
      new HttpError(400, 'validation_failed', '材料没有可用的句子'),
    );

    const response = await call('POST', '/stories', validInput);

    expect(response?.status).toBe(400);
    expect(await response?.json()).toMatchObject({ code: 'validation_failed' });
    expect(clientStatements()).toEqual(['BEGIN', 'ROLLBACK']);
  });

  it('rolls back the new material when storing the story fails', async () => {
    createListeningMaterial.mockResolvedValue({ id: 12, sentenceCount: 2 });
    clientQuery.mockImplementation((sql: string) =>
      sql.startsWith('INSERT')
        ? Promise.reject(new Error('insert failed'))
        : Promise.resolve({ rows: [], rowCount: 0 }),
    );

    const response = await call('POST', '/stories', validInput);

    expect(response?.status).toBe(500);
    expect(createListeningMaterial).toHaveBeenCalledTimes(1);
    expect(clientStatements()).toEqual([
      'BEGIN',
      expect.stringContaining('INSERT INTO practice_stories'),
      'ROLLBACK',
    ]);
  });

  const longText = (length: number): string => 'a'.repeat(length);
  const manyWords = (count: number): string[] => Array.from({ length: count }, (_, i) => `w${i}`);
  const manySentences = (count: number) => Array.from({ length: count }, () => sentences[0]);

  it.each([
    ['a body that is not JSON', 'not json'],
    ['a JSON array body', []],
    ['a missing title', { ...validInput, title: undefined }],
    ['a blank title', { ...validInput, title: '   ' }],
    ['a title of 81 characters', { ...validInput, title: longText(81) }],
    ['words that are not an array', { ...validInput, words: 'harbor' }],
    ['no words', { ...validInput, words: [] }],
    ['a blank word', { ...validInput, words: ['harbor', '  '] }],
    ['a word that is not a string', { ...validInput, words: ['harbor', 3] }],
    ['31 words', { ...validInput, words: manyWords(31) }],
    ['a word of 65 characters', { ...validInput, words: [longText(65)] }],
    ['sentences that are not an array', { ...validInput, sentences: 'Hello.' }],
    ['no sentences', { ...validInput, sentences: [] }],
    ['41 sentences', { ...validInput, sentences: manySentences(41) }],
    ['a sentence that is not an object', { ...validInput, sentences: ['Hello.'] }],
    ['a sentence without en', { ...validInput, sentences: [{ zh: '你好。' }] }],
    ['a sentence with a blank en', { ...validInput, sentences: [{ en: ' ', zh: '你好。' }] }],
    [
      'an en over the limit',
      { ...validInput, sentences: [{ en: longText(SENTENCE_MAX + 1), zh: '' }] },
    ],
    [
      'a zh over the limit',
      { ...validInput, sentences: [{ en: 'Hi.', zh: longText(SENTENCE_MAX + 1) }] },
    ],
    ['a zh that is not a string', { ...validInput, sentences: [{ en: 'Hi.', zh: 5 }] }],
    ['a modelName of 121 characters', { ...validInput, modelName: longText(121) }],
    ['a modelName that is not a string', { ...validInput, modelName: 42 }],
  ])('answers 400 validation_failed for %s without touching the database', async (_, body) => {
    const response = await call('POST', '/stories', body);

    expect(response?.status).toBe(400);
    expect(await response?.json()).toMatchObject({ code: 'validation_failed' });
    expect(clientQuery).not.toHaveBeenCalled();
    expect(createListeningMaterial).not.toHaveBeenCalled();
  });

  it('accepts every limit at its maximum', async () => {
    createListeningMaterial.mockResolvedValue({ id: 12, sentenceCount: 40 });
    respondToClient((sql) => (sql.startsWith('INSERT') ? [storyRow()] : []));

    const response = await call('POST', '/stories', {
      title: longText(80),
      words: manyWords(30),
      sentences: [{ en: longText(SENTENCE_MAX), zh: longText(SENTENCE_MAX) }, ...manySentences(39)],
      modelName: longText(120),
    });

    expect(response?.status).toBe(201);
    const params = clientQuery.mock.calls[1]?.[1] as unknown[];
    expect((params[1] as string[]).length).toBe(30);
    expect((JSON.parse(params[2] as string) as unknown[]).length).toBe(40);
  });
});

describe('GET /api/practice/stories', () => {
  it('lists the stories newest first and omits a material that no longer exists', async () => {
    poolQuery.mockResolvedValue({
      rows: [
        storyRow({ id: '9', title: 'Newer', material_id: null }),
        storyRow({ created_at: '2026-11-27T08:00:00.000Z' }),
      ],
    });

    const response = await call('GET', '/stories');

    expect(response?.status).toBe(200);
    const { stories } = (await response?.json()) as { stories: Array<Record<string, unknown>> };
    expect(stories).toEqual([
      {
        id: 9,
        title: 'Newer',
        words: ['harbor', 'lantern'],
        sentences,
        modelName: 'Test Model',
        createdAt,
      },
      { ...storyBody, createdAt: '2026-11-27T08:00:00.000Z' },
    ]);
    expect(String(poolQuery.mock.calls[0]?.[0])).toContain('ORDER BY created_at DESC, id DESC');
  });

  it('answers an empty list when there are no stories', async () => {
    poolQuery.mockResolvedValue({ rows: [] });

    const response = await call('GET', '/stories');

    expect(await response?.json()).toEqual({ stories: [] });
  });
});

describe('GET /api/practice/stories/:id', () => {
  it('answers one story', async () => {
    poolQuery.mockResolvedValue({ rows: [storyRow()] });

    const response = await call('GET', '/stories/7');

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ story: storyBody });
    expect(poolQuery.mock.calls[0]?.[1]).toEqual([7]);
  });

  it('answers 404 story_not_found for an unknown id', async () => {
    poolQuery.mockResolvedValue({ rows: [] });

    const response = await call('GET', '/stories/404');

    expect(response?.status).toBe(404);
    expect(await response?.json()).toMatchObject({ code: 'story_not_found' });
  });

  it('answers 400 for an id beyond the safe integer range', async () => {
    const response = await call('GET', '/stories/1234567890123456');

    expect(response?.status).toBe(400);
    expect(poolQuery).not.toHaveBeenCalled();
  });

  it.each([
    ['GET', '/stories/abc'],
    ['PUT', '/stories/7'],
    ['PATCH', '/stories/7'],
    ['GET', '/stories/7/material'],
    ['DELETE', '/stories'],
  ])('leaves %s %s to other routes', async (method, path) => {
    expect(await call(method, path)).toBeUndefined();
  });
});

describe('POST /api/practice/stories/:id/material', () => {
  it('returns the story unchanged while its material still exists', async () => {
    respondToClient((sql) => (sql.includes('FOR UPDATE') ? [storyRow()] : []));

    const response = await call('POST', '/stories/7/material');

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ story: storyBody });
    expect(createListeningMaterial).not.toHaveBeenCalled();
    expect(clientStatements()).toEqual(['BEGIN', expect.stringContaining('FOR UPDATE'), 'COMMIT']);
    expect(clientQuery.mock.calls[1]?.[1]).toEqual([7]);
  });

  it('re-creates a deleted material from the stored sentences and links it', async () => {
    createListeningMaterial.mockResolvedValue({ id: 31, sentenceCount: 2 });
    respondToClient((sql) => {
      if (sql.includes('FOR UPDATE')) return [storyRow({ material_id: null })];
      return sql.startsWith('UPDATE') ? [storyRow({ material_id: '31' })] : [];
    });

    const response = await call('POST', '/stories/7/material');

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ story: { ...storyBody, materialId: 31 } });
    expect(createListeningMaterial).toHaveBeenCalledWith(
      { sourceType: 'story', title: 'The Harbor', sentences },
      expect.objectContaining({ query: clientQuery }),
    );
    expect(clientStatements()).toEqual([
      'BEGIN',
      expect.stringContaining('FOR UPDATE'),
      expect.stringContaining('UPDATE practice_stories SET material_id = $2 WHERE id = $1'),
      'COMMIT',
    ]);
    expect(clientQuery.mock.calls[2]?.[1]).toEqual([7, 31]);
  });

  it('answers 404 story_not_found and creates no material for an unknown story', async () => {
    const response = await call('POST', '/stories/404/material');

    expect(response?.status).toBe(404);
    expect(await response?.json()).toMatchObject({ code: 'story_not_found' });
    expect(createListeningMaterial).not.toHaveBeenCalled();
    expect(clientStatements()).toEqual([
      'BEGIN',
      expect.stringContaining('FOR UPDATE'),
      'ROLLBACK',
    ]);
  });

  it('rolls back without linking when the material cannot be created', async () => {
    createListeningMaterial.mockRejectedValue(new Error('material insert failed'));
    respondToClient((sql) => (sql.includes('FOR UPDATE') ? [storyRow({ material_id: null })] : []));

    const response = await call('POST', '/stories/7/material');

    expect(response?.status).toBe(500);
    expect(clientStatements()).toEqual([
      'BEGIN',
      expect.stringContaining('FOR UPDATE'),
      'ROLLBACK',
    ]);
  });
});

describe('DELETE /api/practice/stories/:id', () => {
  it('deletes only the story and keeps its listening material', async () => {
    poolQuery.mockResolvedValue({ rows: [], rowCount: 1 });

    const response = await call('DELETE', '/stories/7');

    expect(response?.status).toBe(204);
    expect(await response?.text()).toBe('');
    expect(poolQuery).toHaveBeenCalledTimes(1);
    expect(poolQuery).toHaveBeenCalledWith('DELETE FROM practice_stories WHERE id = $1', [7]);
    expect(clientQuery).not.toHaveBeenCalled();
    expect(createListeningMaterial).not.toHaveBeenCalled();
  });

  it('answers 404 story_not_found when there is nothing to delete', async () => {
    poolQuery.mockResolvedValue({ rows: [], rowCount: 0 });

    const response = await call('DELETE', '/stories/404');

    expect(response?.status).toBe(404);
    expect(await response?.json()).toMatchObject({ code: 'story_not_found' });
  });
});
