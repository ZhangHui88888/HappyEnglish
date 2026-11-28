import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { MaterialRow, SentenceRow } from '../../server/practice/listening/listening-rows';
import { createListeningMaterial } from '../../server/practice/listening/listening-service';
import { sentencesContentHash } from '../../server/practice/listening/material-content';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { listeningRoutes } from '../../server/practice/routes/listening-routes';

const { query, clientQuery } = vi.hoisted(() => ({ query: vi.fn(), clientQuery: vi.fn() }));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: (operation: (client: unknown) => Promise<unknown>) =>
    operation({ query: clientQuery }),
}));
vi.mock('../../server/chapter-content-loader', () => ({ loadChapterParagraphs: vi.fn() }));
vi.mock('../../server/practice/media/speech-service', () => ({ getSpeechAudioPath: vi.fn() }));
vi.mock('../../server/audio-storage', () => ({ audioFileResponse: vi.fn() }));

const BOOK_ID = '355e94cf-4c40-41ec-8116-0f7aac724389';
const CHAPTER_ID = 'a9301f5c';

type Body = Record<string, unknown>;

async function send(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Body }> {
  const init: RequestInit = {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
  const request = new Request(`http://localhost/api/practice/listening${path}`, init);
  const response = await dispatchRoutes(listeningRoutes, request).catch(practiceErrorResponse);
  if (!response) throw new Error(`no route for ${method} ${path}`);
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : {}) as Body };
}

function callOf(mock: Mock, index: number): { text: string; values: unknown[] } {
  const [text, values] = mock.mock.calls[index] ?? [];
  return { text: String(text), values: (values ?? []) as unknown[] };
}

function materialRow(overrides: Partial<MaterialRow> = {}): MaterialRow {
  return {
    id: 7,
    source_type: 'custom',
    title: 'Pasted',
    book_id: null,
    chapter_id: null,
    book_title: null,
    sentence_count: 2,
    word_count: 8,
    last_studied_at: null,
    created_at: '2026-11-28T08:00:00.000Z',
    rated: 0,
    understood: 0,
    fuzzy: 0,
    lost: 0,
    dictated: 0,
    average_accuracy: null,
    ...overrides,
  };
}

function sentenceRow(overrides: Partial<SentenceRow> = {}): SentenceRow {
  return {
    id: 31,
    ordinal: 1,
    text_en: 'Mr. Smith arrived late.',
    text_zh: '',
    paragraph_key: '1',
    rating: null,
    dictation_attempts: 0,
    dictation_best: null,
    dictation_last: null,
    last_input: null,
    in_error_book: false,
    ...overrides,
  };
}

function rows(...items: unknown[]): { rows: unknown[]; rowCount: number } {
  return { rows: items, rowCount: items.length };
}

/** The pool answers the detail of material 7: its summary, then its sentences. */
function answerDetail(mock: Mock, summary: MaterialRow = materialRow()): void {
  mock
    .mockResolvedValueOnce(rows(summary))
    .mockResolvedValueOnce(
      rows(sentenceRow(), sentenceRow({ id: 32, ordinal: 2, text_en: 'Then Smith sat down.' })),
    );
}

beforeEach(() => {
  query.mockReset();
  clientQuery.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /listening/materials', () => {
  it('lists summaries with their progress, newest study first', async () => {
    query.mockResolvedValueOnce(
      rows(
        materialRow({
          id: 9,
          source_type: 'chapter',
          title: '第一章',
          book_id: BOOK_ID,
          chapter_id: CHAPTER_ID,
          book_title: '我在末世有套房',
          last_studied_at: new Date('2026-11-28T09:30:00Z'),
          created_at: new Date('2026-11-27T10:00:00Z'),
          rated: 3,
          understood: 1,
          fuzzy: 1,
          lost: 1,
          dictated: 2,
          average_accuracy: 0.875,
        }),
        materialRow(),
      ),
    );
    const response = await send('GET', '/materials');
    expect(response.status).toBe(200);
    expect(response.body.materials).toEqual([
      {
        id: 9,
        sourceType: 'chapter',
        title: '第一章',
        bookId: BOOK_ID,
        chapterId: CHAPTER_ID,
        bookTitle: '我在末世有套房',
        sentenceCount: 2,
        wordCount: 8,
        lastStudiedAt: '2026-11-28T09:30:00.000Z',
        createdAt: '2026-11-27T10:00:00.000Z',
        progress: {
          rated: 3,
          understood: 1,
          fuzzy: 1,
          lost: 1,
          dictated: 2,
          averageAccuracy: 0.875,
        },
      },
      {
        id: 7,
        sourceType: 'custom',
        title: 'Pasted',
        sentenceCount: 2,
        wordCount: 8,
        createdAt: '2026-11-28T08:00:00.000Z',
        progress: { rated: 0, understood: 0, fuzzy: 0, lost: 0, dictated: 0 },
      },
    ]);
    const { text, values } = callOf(query, 0);
    expect(text).toContain('ORDER BY COALESCE(m.last_studied_at, m.created_at) DESC, m.id DESC');
    expect(values).toEqual([null]);
  });

  it('filters by source and rejects an unknown one', async () => {
    query.mockResolvedValueOnce(rows());
    expect((await send('GET', '/materials?source=story')).body).toEqual({ materials: [] });
    expect(callOf(query, 0).values).toEqual(['story']);
    const invalid = await send('GET', '/materials?source=book');
    expect(invalid).toMatchObject({ status: 400, body: { code: 'validation_failed' } });
    expect(query).toHaveBeenCalledTimes(1);
  });
});

describe('POST /listening/materials', () => {
  it('splits the pasted text, stores it in one transaction and answers 201 with the detail', async () => {
    clientQuery.mockResolvedValueOnce(rows({ id: 7 })).mockResolvedValueOnce(rows());
    answerDetail(query);
    const text = 'Mr. Smith arrived late. He sat down.\n\nThen it rained hard.';
    const response = await send('POST', '/materials', { title: '  Pasted  ', text });
    expect(response.status).toBe(201);
    const sentences = [
      { en: 'Mr. Smith arrived late.', zh: '', paragraphKey: '1' },
      { en: 'He sat down.', zh: '', paragraphKey: '1' },
      { en: 'Then it rained hard.', zh: '', paragraphKey: '2' },
    ];
    expect(callOf(clientQuery, 0).values).toEqual([
      'custom',
      'Pasted',
      null,
      null,
      null,
      sentencesContentHash(sentences),
      3,
      11,
    ]);
    expect(callOf(clientQuery, 0).text).not.toContain('ON CONFLICT');
    expect(callOf(clientQuery, 1).values).toEqual([
      7,
      sentences.map((sentence) => sentence.en),
      ['', '', ''],
      ['1', '1', '2'],
    ]);
    expect(response.body.material).toMatchObject({ id: 7, sourceType: 'custom', names: ['smith'] });
  });

  it('accepts exactly 20 000 characters and rejects one more as text_too_long', async () => {
    clientQuery.mockResolvedValue(rows({ id: 7 }));
    answerDetail(query);
    const longest = `${'word '.repeat(3999)}word.`;
    expect(longest).toHaveLength(20_000);
    expect((await send('POST', '/materials', { title: 'Long', text: longest })).status).toBe(201);
    const tooLong = await send('POST', '/materials', { title: 'Long', text: `${longest}x` });
    expect(tooLong).toMatchObject({ status: 400, body: { code: 'text_too_long' } });
  });

  it.each([
    ['an empty text', { title: 'Empty', text: '   ' }],
    ['a missing title', { text: 'Hello there, my friend.' }],
    ['a text that is not a string', { title: 'Bad', text: 42 }],
    ['a text without English', { title: '中文', text: '江晨……\n\n——' }],
  ])('rejects %s with validation_failed and writes nothing', async (_case, body) => {
    const response = await send('POST', '/materials', body);
    expect(response).toMatchObject({ status: 400, body: { code: 'validation_failed' } });
    expect(clientQuery).not.toHaveBeenCalled();
  });
});

describe('GET /listening/materials/:id', () => {
  it('returns the sentences in order with optional fields only when set, plus the names', async () => {
    query.mockResolvedValueOnce(rows(materialRow())).mockResolvedValueOnce(
      rows(
        sentenceRow({ paragraph_key: null }),
        sentenceRow({
          id: 32,
          ordinal: 2,
          text_en: 'Then Smith sat down.',
          text_zh: '然后史密斯坐下了。',
          rating: 'fuzzy',
          dictation_attempts: 2,
          dictation_best: 1,
          dictation_last: 0.75,
          last_input: 'then smith sat',
          in_error_book: true,
        }),
      ),
    );
    const response = await send('GET', '/materials/7');
    expect(response.status).toBe(200);
    const material = response.body.material as Body;
    expect(material.sentences).toEqual([
      {
        id: 31,
        ordinal: 1,
        textEn: 'Mr. Smith arrived late.',
        textZh: '',
        dictationAttempts: 0,
        inErrorBook: false,
      },
      {
        id: 32,
        ordinal: 2,
        textEn: 'Then Smith sat down.',
        textZh: '然后史密斯坐下了。',
        paragraphKey: '1',
        rating: 'fuzzy',
        dictationAttempts: 2,
        dictationBest: 1,
        dictationLast: 0.75,
        lastInput: 'then smith sat',
        inErrorBook: true,
      },
    ]);
    expect(material.names).toEqual(['smith']);
    expect(callOf(query, 1).text).toContain('ORDER BY s.ordinal');
  });

  it('answers 404 material_not_found for an unknown id', async () => {
    query.mockResolvedValueOnce(rows());
    const response = await send('GET', '/materials/404');
    expect(response).toMatchObject({ status: 404, body: { code: 'material_not_found' } });
  });
});

describe('PATCH and DELETE /listening/materials/:id', () => {
  it('renames with a trimmed title and returns the summary', async () => {
    query
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce(rows(materialRow({ title: 'New' })));
    const response = await send('PATCH', '/materials/7', { title: '  New  ' });
    expect(response.status).toBe(200);
    expect(response.body.material).toMatchObject({ id: 7, title: 'New' });
    expect(callOf(query, 0).values).toEqual([7, 'New']);
  });

  it('answers 404 when renaming or deleting an unknown material and 400 for an empty title', async () => {
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    expect((await send('PATCH', '/materials/8', { title: 'x' })).body.code).toBe(
      'material_not_found',
    );
    expect(await send('DELETE', '/materials/8')).toMatchObject({
      status: 404,
      body: { code: 'material_not_found' },
    });
    expect((await send('PATCH', '/materials/8', { title: ' ' })).status).toBe(400);
  });

  it('deletes with 204', async () => {
    query.mockResolvedValueOnce({ rows: [], rowCount: 1 });
    expect((await send('DELETE', '/materials/7')).status).toBe(204);
    expect(callOf(query, 0)).toEqual({
      text: 'DELETE FROM listening_materials WHERE id = $1',
      values: [7],
    });
  });
});

describe('createListeningMaterial', () => {
  const sentences = [
    { en: 'Mr. Smith arrived. He sat down.', zh: '史密斯先生到了。', paragraphKey: 'k1' },
    { en: 'Then it rained.', zh: '' },
  ];

  it('stores the given sentences as they are inside the caller’s transaction', async () => {
    const client = { query: vi.fn() };
    client.query.mockResolvedValueOnce(rows({ id: 12 })).mockResolvedValueOnce(rows());
    const created = await createListeningMaterial(
      { sourceType: 'story', title: 'A story', sentences },
      client as never,
    );
    expect(created).toEqual({ id: 12, sentenceCount: 2 });
    expect(callOf(client.query, 0).values).toEqual([
      'story',
      'A story',
      null,
      null,
      null,
      sentencesContentHash(sentences),
      2,
      9,
    ]);
    expect(callOf(client.query, 1).values).toEqual([
      12,
      ['Mr. Smith arrived. He sat down.', 'Then it rained.'],
      ['史密斯先生到了。', ''],
      ['k1', null],
    ]);
    expect(query).not.toHaveBeenCalled();
    expect(clientQuery).not.toHaveBeenCalled();
  });

  it('opens its own transaction without a client', async () => {
    clientQuery.mockResolvedValueOnce(rows({ id: 13 })).mockResolvedValueOnce(rows());
    const created = await createListeningMaterial({
      sourceType: 'chapter',
      title: 'T',
      sentences,
      bookId: 'b',
      chapterId: 'c',
      bookTitle: 'Book',
    });
    expect(created).toEqual({ id: 13, sentenceCount: 2 });
    expect(callOf(clientQuery, 0).values.slice(0, 5)).toEqual(['chapter', 'T', 'b', 'c', 'Book']);
  });

  it('rejects an empty sentence list', async () => {
    await expect(
      createListeningMaterial({ sourceType: 'story', title: 'Empty', sentences: [] }),
    ).rejects.toMatchObject({ status: 400, code: 'validation_failed' });
    expect(clientQuery).not.toHaveBeenCalled();
  });
});
