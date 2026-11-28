import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { Paragraph } from 'src/models/novel';
import type { MaterialRow } from '../../server/practice/listening/listening-rows';
import {
  chapterParagraphUnits,
  contentHash,
} from '../../server/practice/listening/material-content';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { listeningRoutes } from '../../server/practice/routes/listening-routes';

const { query, clientQuery, loadChapterParagraphs } = vi.hoisted(() => ({
  query: vi.fn(),
  clientQuery: vi.fn(),
  loadChapterParagraphs: vi.fn(),
}));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: (operation: (client: unknown) => Promise<unknown>) =>
    operation({ query: clientQuery }),
}));
vi.mock('../../server/chapter-content-loader', () => ({ loadChapterParagraphs }));
vi.mock('../../server/practice/media/speech-service', () => ({ getSpeechAudioPath: vi.fn() }));
vi.mock('../../server/audio-storage', () => ({ audioFileResponse: vi.fn() }));

const BOOK_ID = '355e94cf-4c40-41ec-8116-0f7aac724389';
const CHAPTER_ID = 'a9301f5c';
const CHAPTER_CONFLICT = "ON CONFLICT (chapter_id) WHERE source_type = 'chapter' DO NOTHING";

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

/** Summary row of the imported chapter material 7. */
const MATERIAL_ROW: MaterialRow = {
  id: 7,
  source_type: 'chapter',
  title: '第一章',
  book_id: BOOK_ID,
  chapter_id: CHAPTER_ID,
  book_title: '我在末世有套房',
  sentence_count: 2,
  word_count: 13,
  last_studied_at: null,
  created_at: '2026-11-28T08:00:00.000Z',
  rated: 0,
  understood: 0,
  fuzzy: 0,
  lost: 0,
  dictated: 0,
  average_accuracy: null,
};

function rows(...items: unknown[]): { rows: unknown[]; rowCount: number } {
  return { rows: items, rowCount: items.length };
}

beforeEach(() => {
  query.mockReset();
  clientQuery.mockReset();
  loadChapterParagraphs.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /listening/chapter-candidates', () => {
  it('lists the books that have an English chapter when no book is given', async () => {
    query.mockResolvedValue(
      rows({ book_id: BOOK_ID, book_title: '我在末世有套房', translated_chapters: 11 }),
    );
    for (const path of ['/chapter-candidates', '/chapter-candidates?bookId=%20']) {
      const response = await send('GET', path);
      expect(response.body).toEqual({
        books: [{ bookId: BOOK_ID, bookTitle: '我在末世有套房', translatedChapters: 11 }],
      });
    }
    expect(query).toHaveBeenCalledTimes(2);
    expect(callOf(query, 0).text).toContain('JOIN chapter_contents cc ON cc.book_id = bs.id');
    expect(callOf(query, 0).values).toEqual([]);
  });

  it('lists the chapters of a book in reading order with the imported material', async () => {
    query.mockResolvedValueOnce(
      rows(
        {
          book_id: BOOK_ID,
          book_title: '我在末世有套房',
          chapter_id: '6f2480a2',
          chapter_title: '前言',
          translated_paragraphs: 40,
          material_id: null,
        },
        {
          book_id: BOOK_ID,
          book_title: '我在末世有套房',
          chapter_id: CHAPTER_ID,
          chapter_title: '第一章 一罐可乐引发的绑架',
          translated_paragraphs: 75,
          material_id: 4,
        },
      ),
    );
    const response = await send('GET', `/chapter-candidates?bookId=${BOOK_ID}`);
    expect(response.body.chapters).toEqual([
      {
        bookId: BOOK_ID,
        bookTitle: '我在末世有套房',
        chapterId: '6f2480a2',
        chapterTitle: '前言',
        translatedParagraphs: 40,
      },
      {
        bookId: BOOK_ID,
        bookTitle: '我在末世有套房',
        chapterId: CHAPTER_ID,
        chapterTitle: '第一章 一罐可乐引发的绑架',
        translatedParagraphs: 75,
        materialId: 4,
      },
    ]);
    expect(callOf(query, 0).values).toEqual([BOOK_ID]);
    expect(callOf(query, 0).text).toContain('ORDER BY x.position');
  });
});

describe('POST /listening/materials/from-chapter', () => {
  const paragraphs: Paragraph[] = [
    {
      id: 'p1',
      text: '一滴冷汗滑过江晨的额前。',
      selectedTranslationId: 't1',
      translations: [
        {
          id: 't1',
          aiModelId: 'model',
          translation: 'A bead of cold sweat slid down Jiang Chen’s forehead. He swallowed hard.',
        },
      ],
    },
    { id: 'p2', text: '起码有36D……', selectedTranslationId: '', translations: [] },
  ];
  const units = chapterParagraphUnits(paragraphs, 'target');
  const hash = contentHash(units.map((unit) => [unit.key, unit.en, unit.zh]));
  const meta = { book_title: '我在末世有套房', side: 'target', chapter_title: '第一章' };
  const input = { bookId: BOOK_ID, chapterId: CHAPTER_ID };

  beforeEach(() => {
    loadChapterParagraphs.mockResolvedValue(paragraphs);
  });

  /**
   * The pool answers the chapter meta; the transaction answers in order, then the material
   * detail (its summary and an empty sentence list).
   */
  function answerImport(metaRow: Body, ...clientAnswers: unknown[]): void {
    query.mockResolvedValueOnce(rows(metaRow));
    for (const answer of clientAnswers) clientQuery.mockResolvedValueOnce(answer);
    clientQuery.mockResolvedValueOnce(rows(MATERIAL_ROW)).mockResolvedValueOnce(rows());
  }

  it('creates the material through the partial unique index', async () => {
    answerImport(meta, rows({ id: 7 }), rows());
    const response = await send('POST', '/materials/from-chapter', input);
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('created');
    expect(loadChapterParagraphs).toHaveBeenCalledWith(BOOK_ID, CHAPTER_ID);
    expect(callOf(query, 0).values).toEqual([BOOK_ID, CHAPTER_ID]);
    const insert = callOf(clientQuery, 0);
    expect(insert.text).toContain(CHAPTER_CONFLICT);
    expect(insert.values).toEqual([
      'chapter',
      '第一章',
      BOOK_ID,
      CHAPTER_ID,
      '我在末世有套房',
      hash,
      2,
      13,
    ]);
    expect(callOf(clientQuery, 1).values).toEqual([
      7,
      ['A bead of cold sweat slid down Jiang Chen’s forehead.', 'He swallowed hard.'],
      ['一滴冷汗滑过江晨的额前。', '一滴冷汗滑过江晨的额前。'],
      ['p1', 'p1'],
    ]);
    expect(response.body.material).toMatchObject({ id: 7, sourceType: 'chapter' });
  });

  it('reuses an unchanged material and only refreshes the book reference', async () => {
    answerImport(meta, rows(), rows({ id: 7, content_hash: hash, has_progress: true }), rows());
    const response = await send('POST', '/materials/from-chapter', input);
    expect(response.body.status).toBe('reused');
    expect(callOf(clientQuery, 1).text).toContain('FOR UPDATE OF m');
    expect(callOf(clientQuery, 1).values).toEqual([CHAPTER_ID]);
    expect(callOf(clientQuery, 2).values).toEqual([7, BOOK_ID, '我在末世有套房']);
    const statements = clientQuery.mock.calls.map(([text]) => String(text));
    expect(statements.some((text) => text.startsWith('DELETE'))).toBe(false);
  });

  it('refuses a changed material that has progress unless replace is set', async () => {
    answerImport(meta, rows(), rows({ id: 7, content_hash: 'old', has_progress: true }));
    const response = await send('POST', '/materials/from-chapter', input);
    expect(response).toMatchObject({ status: 409, body: { code: 'material_changed' } });
    expect(clientQuery).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['with replace: true and progress', { ...input, replace: true }, true],
    ['without progress', input, false],
  ])('replaces the sentences of a changed material %s', async (_case, body, hasProgress) => {
    answerImport(
      meta,
      rows(),
      rows({ id: 7, content_hash: 'old', has_progress: hasProgress }),
      rows(),
      rows(),
      rows(),
    );
    const response = await send('POST', '/materials/from-chapter', body);
    expect(response.body.status).toBe('replaced');
    expect(callOf(clientQuery, 2)).toEqual({
      text: 'DELETE FROM listening_sentences WHERE material_id = $1',
      values: [7],
    });
    expect(callOf(clientQuery, 3).values).toEqual([7, BOOK_ID, '我在末世有套房', hash, 2, 13]);
    expect(callOf(clientQuery, 4).values[0]).toBe(7);
  });

  it('answers 409 conflict when the material vanished between insert and lock', async () => {
    answerImport(meta, rows(), rows());
    const response = await send('POST', '/materials/from-chapter', input);
    expect(response).toMatchObject({ status: 409, body: { code: 'conflict' } });
  });

  it('maps the loader’s missing-chapter error to 404 and keeps other failures as 500', async () => {
    loadChapterParagraphs.mockRejectedValueOnce(new Error('章节不存在或不属于当前书籍'));
    const missing = await send('POST', '/materials/from-chapter', input);
    expect(missing).toMatchObject({ status: 404, body: { code: 'chapter_not_found' } });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loadChapterParagraphs.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    const broken = await send('POST', '/materials/from-chapter', input);
    expect(broken).toMatchObject({ status: 500, body: { code: 'internal_error' } });
  });

  it('answers 404 when the book row is gone', async () => {
    query.mockResolvedValueOnce(rows());
    const response = await send('POST', '/materials/from-chapter', input);
    expect(response).toMatchObject({ status: 404, body: { code: 'chapter_not_found' } });
  });

  it.each([
    ['the book has no English side', { ...meta, side: null }, paragraphs],
    ['no paragraph has English', meta, [paragraphs[1]!]],
  ])('answers 400 chapter_not_translated when %s', async (_case, metaRow, chapter) => {
    loadChapterParagraphs.mockResolvedValueOnce(chapter);
    query.mockResolvedValueOnce(rows(metaRow));
    const response = await send('POST', '/materials/from-chapter', input);
    expect(response).toMatchObject({ status: 400, body: { code: 'chapter_not_translated' } });
    expect(clientQuery).not.toHaveBeenCalled();
  });

  it('uses the paragraph source of a book written in English', async () => {
    loadChapterParagraphs.mockResolvedValueOnce([
      {
        id: 'e1',
        text: 'Hello there, my old friend.',
        selectedTranslationId: 'z1',
        translations: [{ id: 'z1', aiModelId: 'model', translation: '你好，老朋友。' }],
      },
    ]);
    answerImport({ side: 'source', chapter_title: '', book_title: '' }, rows({ id: 7 }), rows());
    const response = await send('POST', '/materials/from-chapter', input);
    expect(response.body.status).toBe('created');
    expect(callOf(clientQuery, 0).values.slice(1, 5)).toEqual([
      CHAPTER_ID,
      BOOK_ID,
      CHAPTER_ID,
      null,
    ]);
    expect(callOf(clientQuery, 1).values.slice(1)).toEqual([
      ['Hello there, my old friend.'],
      ['你好，老朋友。'],
      ['e1'],
    ]);
  });

  it.each([
    ['a missing chapterId', { bookId: BOOK_ID }],
    ['an empty bookId', { bookId: ' ', chapterId: CHAPTER_ID }],
    ['a replace flag that is not a boolean', { ...input, replace: 'yes' }],
  ])('rejects %s with validation_failed', async (_case, body) => {
    const response = await send('POST', '/materials/from-chapter', body);
    expect(response).toMatchObject({ status: 400, body: { code: 'validation_failed' } });
    expect(loadChapterParagraphs).not.toHaveBeenCalled();
  });
});
