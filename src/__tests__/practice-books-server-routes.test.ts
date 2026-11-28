import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChapterSessionSummary } from '../../server/practice/sessions/session-queries';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { booksRoutes } from '../../server/practice/routes/books-routes';

const mocks = vi.hoisted(() => {
  const query = vi.fn();
  return {
    query,
    withTransaction: vi.fn((operation: (client: { query: typeof query }) => Promise<unknown>) =>
      operation({ query }),
    ),
    loadChapterSessionSummaries: vi.fn(),
    loadCompletedChapterCounts: vi.fn(),
    endUnfinishedChapterSessions: vi.fn(() => Promise.resolve()),
    loadLearnerStates: vi.fn(),
  };
});
const { query } = mocks;
vi.mock('../../server/database', () => ({
  getPool: () => ({ query: mocks.query }),
  withTransaction: mocks.withTransaction,
}));
vi.mock('../../server/practice/sessions/session-queries', () => ({
  loadChapterSessionSummaries: mocks.loadChapterSessionSummaries,
  loadCompletedChapterCounts: mocks.loadCompletedChapterCounts,
  endUnfinishedChapterSessions: mocks.endUnfinishedChapterSessions,
}));
vi.mock('../../server/practice/learner/learner-state', () => ({
  loadLearnerStates: mocks.loadLearnerStates,
}));

type Rows = Array<Record<string, unknown>>;
type Responder = [RegExp, (params: unknown[]) => Rows];

const SQL = {
  builtinRows: /WHERE kind = 'builtin'/,
  bookList: /FROM word_books b\s+ORDER BY b\.kind = 'custom'/,
  bookOne: /FROM word_books b WHERE b\.id = \$1::bigint/,
  bookProgress: /GROUP BY i\.book_id/,
  chapterProgress: /GROUP BY i\.chapter_id/,
  lockRow: /FOR UPDATE/,
  kind: /SELECT kind FROM word_books/,
  source: /SELECT kind, title, description, words_per_chapter, source/,
  match: /SELECT id::int AS id, normalized_headword\s+FROM dictionary_entries/,
  insertBook: /VALUES \('custom'/,
  replaceBook: /SET title = \$2::text, description = \$3::text/,
  insertChapters: /unnest\(\$2::int\[\], \$3::text\[\], \$4::int\[\]\)/,
  insertItems: /AS u\(chapter_position/,
  deleteChapters: /DELETE FROM word_book_chapters/,
  deleteBook: /DELETE FROM word_books WHERE/,
  patch: /in_library = COALESCE/,
  rechapterCustom: /SET words_per_chapter = \$2::int, word_order = \$3::text, word_count/,
  fill: /generate_series/,
  updateLayout: /skip_tags = \$4::text\[\]/,
  chapterRefs: /LEFT JOIN word_book_chapters c ON c\.id = \$2::bigint/,
  chapterSources: /WHERE i\.chapter_id = \$1::bigint/,
  dictionary: /e\.id = ANY\(\$1::bigint\[\]\)/,
};

function bookRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 7,
    kind: 'custom',
    builtin_key: null,
    title: 'My words',
    description: '',
    exam_tag: null,
    skip_tags: [],
    skipped_count: 0,
    words_per_chapter: 5,
    word_order: 'original',
    word_count: 3,
    in_library: true,
    last_studied_at: null,
    last_chapter_id: null,
    chapter_count: 1,
    ...overrides,
  };
}

const builtinRow = bookRow({
  id: 1,
  kind: 'builtin',
  builtin_key: 'ielts',
  title: 'IELTS',
  exam_tag: 'ielts',
  skip_tags: ['zk', 'gk'],
  skipped_count: 1716,
  words_per_chapter: 50,
  word_order: 'frequency',
  word_count: 3052,
  chapter_count: 62,
  last_studied_at: new Date('2026-11-27T08:00:00.000Z'),
  last_chapter_id: 11,
});

const storedSource = {
  chapters: [
    { title: 'Unit 1', text: 'pear 梨\napple 苹果\nfig 无花果\nkiwi 猕猴桃\ndate 枣\nlime 青柠' },
    { text: 'plum 李子' },
  ],
};

function lockedRow(row: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    id: row.id,
    kind: row.kind,
    builtin_key: row.builtin_key,
    skip_tags: row.skip_tags,
    words_per_chapter: row.words_per_chapter,
    word_order: row.word_order,
    word_count: row.word_count,
    studied: false,
    source: row.kind === 'custom' ? storedSource : null,
    ...extra,
  };
}

function respond(...responders: Responder[]): void {
  query.mockImplementation((sql: string, params: unknown[] = []) => {
    const match = responders.find(([pattern]) => pattern.test(sql));
    return Promise.resolve({ rows: match ? match[1](params) : [] });
  });
}

/** Responders for a book that exists (detail, summary, lock) with one chapter. */
function bookResponders(row: Record<string, unknown>): Responder[] {
  return [
    [SQL.bookOne, () => [row]],
    [SQL.lockRow, () => [lockedRow(row)]],
    [SQL.kind, () => [{ kind: row.kind }]],
    [SQL.source, () => [{ ...row, source: storedSource }]],
    [
      SQL.chapterProgress,
      () => [
        { id: 11, position: 1, title: 'Unit 1', word_count: 5, learned: 3, mastered: 1 },
        { id: 12, position: 2, title: null, word_count: 2, learned: 1, mastered: 0 },
      ],
    ],
  ];
}

function callsMatching(pattern: RegExp): unknown[][] {
  return query.mock.calls.filter(([sql]) => pattern.test(String(sql))).map(([, params]) => params);
}

async function call(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const init: RequestInit =
    body === undefined
      ? { method }
      : { method, body: typeof body === 'string' ? body : JSON.stringify(body) };
  const response = await dispatchRoutes(
    booksRoutes,
    new Request(`http://localhost/api/practice${path}`, init),
  ).catch(practiceErrorResponse);
  if (!response) throw new Error(`no route for ${method} ${path}`);
  const text = await response.text();
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as Record<string, unknown>) : {},
  };
}

beforeEach(() => {
  query.mockReset();
  mocks.withTransaction.mockClear();
  mocks.endUnfinishedChapterSessions.mockClear();
  mocks.loadChapterSessionSummaries.mockReset();
  mocks.loadChapterSessionSummaries.mockResolvedValue(new Map<number, ChapterSessionSummary>());
  mocks.loadCompletedChapterCounts.mockReset();
  mocks.loadCompletedChapterCounts.mockResolvedValue(new Map([[1, 4]]));
  mocks.loadLearnerStates.mockReset();
  mocks.loadLearnerStates.mockImplementation((keys: string[]) =>
    Promise.resolve(
      new Map(
        keys.map((wordKey) => [
          wordKey,
          {
            wordKey,
            isFavorite: false,
            isMastered: false,
            inErrorBook: false,
            inReview: false,
            correctCount: 0,
            wrongCount: 0,
            streak: 0,
          },
        ]),
      ),
    ),
  );
});

describe('GET /books', () => {
  it('ensures the built-in books first, then lists built-ins in tag order and custom books', async () => {
    const studied = ['ielts', 'toefl', 'gre', 'cet6', 'cet4', 'ky', 'gk', 'zk'].map((tag, i) => ({
      id: i + 1,
      builtin_key: tag,
      word_count: 1,
      skip_tags: [],
      studied: true,
    }));
    respond(
      [SQL.builtinRows, () => studied],
      [SQL.bookList, () => [builtinRow, bookRow()]],
      [SQL.bookProgress, () => [{ book_id: 1, learned: 120, mastered: 30 }]],
    );
    const { status, body } = await call('GET', '/books');
    expect(status).toBe(200);
    const sql = query.mock.calls.map(([text]) => String(text));
    expect(sql.findIndex((text) => SQL.builtinRows.test(text))).toBe(0);
    expect(callsMatching(SQL.bookList)[0]).toEqual([
      ['ielts', 'toefl', 'gre', 'cet6', 'cet4', 'ky', 'gk', 'zk'],
    ]);
    expect(callsMatching(SQL.bookProgress)[0]).toEqual([null]);
    expect(body.books).toEqual([
      {
        id: 1,
        kind: 'builtin',
        title: 'IELTS',
        builtinKey: 'ielts',
        description: '',
        examTag: 'ielts',
        skipTags: ['zk', 'gk'],
        skippedWords: 1716,
        wordsPerChapter: 50,
        wordOrder: 'frequency',
        wordCount: 3052,
        chapterCount: 62,
        inLibrary: true,
        lastStudiedAt: '2026-11-27T08:00:00.000Z',
        lastChapterId: 11,
        progress: { learnedWords: 120, masteredWords: 30, completedChapters: 4 },
      },
      {
        id: 7,
        kind: 'custom',
        title: 'My words',
        description: '',
        skipTags: [],
        skippedWords: 0,
        wordsPerChapter: 5,
        wordOrder: 'original',
        wordCount: 3,
        chapterCount: 1,
        inLibrary: true,
        progress: { learnedWords: 0, masteredWords: 0, completedChapters: 0 },
      },
    ]);
  });
});

describe('POST /books', () => {
  const input = {
    title: '  My words ',
    description: 'From class',
    wordsPerChapter: 5,
    chapters: [
      {
        title: 'Unit 1',
        text: '1. pear 梨\napple n. 苹果\nfig\nPear 重复\n放弃\nkiwi 猕猴桃\ndate 枣\nlime 青柠',
      },
      { title: '  ', text: 'plum\tn. 李子\n\napple' },
    ],
  };

  it('stores the submission, splits large blocks and reports what it could not use', async () => {
    respond(
      [SQL.insertBook, () => [{ id: 7 }]],
      [
        SQL.match,
        () => [
          { id: 101, normalized_headword: 'pear' },
          { id: 102, normalized_headword: 'apple' },
          { id: 105, normalized_headword: 'date' },
        ],
      ],
      ...bookResponders(bookRow({ word_count: 7, chapter_count: 3 })),
    );
    const { status, body } = await call('POST', '/books', input);
    expect(status).toBe(201);
    expect(callsMatching(SQL.insertBook)[0]).toEqual([
      'My words',
      'From class',
      5,
      7,
      JSON.stringify({
        chapters: [
          { title: 'Unit 1', text: input.chapters[0]?.text },
          { text: 'plum\tn. 李子\n\napple' },
        ],
      }),
    ]);
    expect(callsMatching(SQL.insertChapters)[0]).toEqual([
      7,
      [1, 2, 3],
      ['Unit 1 1', 'Unit 1 2', null],
      [5, 1, 1],
    ]);
    expect(callsMatching(SQL.insertItems)[0]).toEqual([
      7,
      [1, 1, 1, 1, 1, 2, 3],
      [1, 2, 3, 4, 5, 1, 1],
      ['pear', 'apple', 'fig', 'kiwi', 'date', 'lime', 'plum'],
      ['pear', 'apple', 'fig', 'kiwi', 'date', 'lime', 'plum'],
      [101, 102, null, null, 105, null, null],
      ['梨', 'n. 苹果', null, '猕猴桃', '枣', '青柠', 'n. 李子'],
    ]);
    expect(callsMatching(SQL.match)[0]).toEqual([
      ['pear', 'apple', 'fig', 'kiwi', 'date', 'lime', 'plum'],
    ]);
    expect(body).toMatchObject({
      duplicates: 2,
      invalidLines: ['放弃'],
      unmatched: ['fig', 'kiwi', 'lime', 'plum'],
      book: { id: 7, kind: 'custom', wordCount: 7, inLibrary: true },
    });
    expect((body.book as { chapters: unknown[] }).chapters).toHaveLength(2);
  });

  it.each([
    ['a missing title', { ...input, title: ' ' }],
    ['a title over 80 characters', { ...input, title: 'x'.repeat(81) }],
    ['a chapter size below 5', { ...input, wordsPerChapter: 4 }],
    ['a chapter size above 500', { ...input, wordsPerChapter: 501 }],
    ['chapters that are not a list', { ...input, chapters: 'apple' }],
    ['a block without text', { ...input, chapters: [{ title: 'x' }] }],
    ['a description over 500 characters', { ...input, description: 'x'.repeat(501) }],
    ['a body that is not JSON', 'not json'],
  ])('rejects %s with 400 validation_failed', async (_case, body) => {
    const response = await call('POST', '/books', body);
    expect(response).toMatchObject({ status: 400, body: { code: 'validation_failed' } });
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects a list without any valid word with 400 no_words', async () => {
    const response = await call('POST', '/books', { ...input, chapters: [{ text: '放弃\n123' }] });
    expect(response).toMatchObject({ status: 400, body: { code: 'no_words' } });
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects more than 5000 distinct words with 400 too_many_words', async () => {
    const text = Array.from({ length: 5001 }, (_, index) => `w${index}`).join('\n');
    const response = await call('POST', '/books', { ...input, chapters: [{ text }] });
    expect(response).toMatchObject({ status: 400, body: { code: 'too_many_words' } });
  });

  it('accepts exactly 5000 distinct words', async () => {
    respond([SQL.insertBook, () => [{ id: 7 }]], ...bookResponders(bookRow()));
    const text = Array.from({ length: 5000 }, (_, index) => `w${index}`).join('\n');
    const response = await call('POST', '/books', { ...input, chapters: [{ text }] });
    expect(response.status).toBe(201);
    expect((callsMatching(SQL.insertItems)[0]?.[3] as string[]).length).toBe(5000);
  });
});

describe('GET /books/:id', () => {
  it('returns the detail with chapter progress and the latest sessions', async () => {
    mocks.loadChapterSessionSummaries.mockResolvedValue(
      new Map<number, ChapterSessionSummary>([
        [11, { lastAccuracy: 0.8, lastSessionAt: '2026-11-27T09:00:00.000Z', completed: true }],
        [
          12,
          {
            unfinishedSessionId: 55,
            unfinishedMode: 'recall',
            unfinishedCompleted: 3,
            unfinishedTotal: 40,
            completed: false,
          },
        ],
      ]),
    );
    respond(...bookResponders(builtinRow));
    const { status, body } = await call('GET', '/books/1');
    expect(status).toBe(200);
    expect(mocks.loadChapterSessionSummaries).toHaveBeenCalledWith(1);
    expect(body.book).toMatchObject({
      id: 1,
      builtinKey: 'ielts',
      progress: { learnedWords: 4, masteredWords: 1, completedChapters: 4 },
      chapters: [
        {
          id: 11,
          position: 1,
          title: 'Unit 1',
          wordCount: 5,
          learnedWords: 3,
          masteredWords: 1,
          lastAccuracy: 0.8,
          lastSessionAt: '2026-11-27T09:00:00.000Z',
          completed: true,
        },
        {
          id: 12,
          position: 2,
          wordCount: 2,
          learnedWords: 1,
          masteredWords: 0,
          unfinishedSessionId: 55,
          unfinishedMode: 'recall',
          unfinishedCompleted: 3,
          unfinishedTotal: 40,
        },
      ],
    });
    const chapters = (body.book as { chapters: Array<Record<string, unknown>> }).chapters;
    expect(chapters[0]).not.toHaveProperty('unfinishedTotal');
    expect(chapters[1]).not.toHaveProperty('completed');
    expect(chapters[1]).not.toHaveProperty('title');
  });

  it('answers 404 book_not_found for an unknown book', async () => {
    respond();
    expect(await call('GET', '/books/99')).toMatchObject({
      status: 404,
      body: { code: 'book_not_found' },
    });
  });

  it('answers 400 for an id beyond the integer range', async () => {
    expect(await call('GET', '/books/1234567890123456')).toMatchObject({
      status: 400,
      body: { code: 'validation_failed' },
    });
  });
});

describe('PUT /books/:id', () => {
  const input = { title: 'New', wordsPerChapter: 5, chapters: [{ text: 'apple 苹果' }] };

  it('replaces every chapter of a custom book after ending its unfinished sessions', async () => {
    respond(...bookResponders(bookRow()));
    const { status, body } = await call('PUT', '/books/7', input);
    expect(status).toBe(200);
    expect(mocks.endUnfinishedChapterSessions).toHaveBeenCalledWith(7, expect.anything());
    expect(callsMatching(SQL.deleteChapters)).toEqual([[7]]);
    expect(callsMatching(SQL.replaceBook)[0]).toEqual([
      7,
      'New',
      '',
      5,
      1,
      JSON.stringify({ chapters: [{ text: 'apple 苹果' }] }),
    ]);
    expect(callsMatching(SQL.insertItems)[0]?.[3]).toEqual(['apple']);
    expect(body).toMatchObject({ duplicates: 0, invalidLines: [], unmatched: ['apple'] });
  });

  it('refuses a built-in book with 409 builtin_readonly', async () => {
    respond(...bookResponders(builtinRow));
    expect(await call('PUT', '/books/1', input)).toMatchObject({
      status: 409,
      body: { code: 'builtin_readonly' },
    });
    expect(callsMatching(SQL.deleteChapters)).toHaveLength(0);
    expect(mocks.endUnfinishedChapterSessions).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown book', async () => {
    respond();
    expect((await call('PUT', '/books/99', input)).body.code).toBe('book_not_found');
  });
});

describe('PATCH /books/:id', () => {
  it('renames a custom book and moves it out of the library', async () => {
    respond(...bookResponders(bookRow({ title: 'Renamed' })));
    const { status, body } = await call('PATCH', '/books/7', {
      title: ' Renamed ',
      description: '',
      inLibrary: false,
    });
    expect(status).toBe(200);
    expect(callsMatching(SQL.patch)[0]).toEqual([7, 'Renamed', '', false]);
    expect(body.book).toMatchObject({ id: 7, title: 'Renamed' });
    expect(body.book).not.toHaveProperty('chapters');
  });

  it('lets a built-in book join the library but not change its title', async () => {
    respond(...bookResponders(builtinRow));
    expect((await call('PATCH', '/books/1', { inLibrary: true })).status).toBe(200);
    expect(callsMatching(SQL.patch)[0]).toEqual([1, null, null, true]);
    expect(await call('PATCH', '/books/1', { title: 'Mine' })).toMatchObject({
      status: 409,
      body: { code: 'builtin_readonly' },
    });
    expect(callsMatching(SQL.patch)).toHaveLength(1);
  });

  it('changes nothing for an empty patch and validates the fields', async () => {
    respond(...bookResponders(bookRow()));
    expect((await call('PATCH', '/books/7', {})).status).toBe(200);
    expect(callsMatching(SQL.patch)).toHaveLength(0);
    expect((await call('PATCH', '/books/7', { inLibrary: 'yes' })).body.code).toBe(
      'validation_failed',
    );
    expect((await call('PATCH', '/books/7', { title: '' })).body.code).toBe('validation_failed');
  });

  it('answers 404 for an unknown book', async () => {
    respond();
    expect((await call('PATCH', '/books/99', { inLibrary: true })).status).toBe(404);
  });
});

describe('DELETE /books/:id', () => {
  it('deletes a custom book after ending its unfinished sessions', async () => {
    respond(...bookResponders(bookRow()));
    const { status } = await call('DELETE', '/books/7');
    expect(status).toBe(204);
    expect(mocks.endUnfinishedChapterSessions).toHaveBeenCalledWith(7, expect.anything());
    expect(callsMatching(SQL.deleteBook)).toEqual([[7]]);
  });

  it('refuses a built-in book and answers 404 for an unknown one', async () => {
    respond(...bookResponders(builtinRow));
    expect((await call('DELETE', '/books/1')).body.code).toBe('builtin_readonly');
    expect(callsMatching(SQL.deleteBook)).toHaveLength(0);
    respond();
    expect((await call('DELETE', '/books/99')).status).toBe(404);
  });
});

describe('POST /books/:id/rechapter', () => {
  it('rebuilds a built-in book with the new layout and skip tags', async () => {
    respond(...bookResponders(builtinRow), [
      SQL.fill,
      () => [{ word_count: 4768, skipped_count: 0 }],
    ]);
    const { status, body } = await call('POST', '/books/1/rechapter', {
      wordsPerChapter: 100,
      wordOrder: 'shuffle',
      skipTags: [],
    });
    expect(status).toBe(200);
    expect(mocks.endUnfinishedChapterSessions).toHaveBeenCalledWith(1, expect.anything());
    expect(callsMatching(SQL.deleteChapters)).toEqual([[1]]);
    expect(callsMatching(SQL.fill)[0]).toEqual([
      'ielts',
      "^[A-Za-z][A-Za-z' -]*$",
      [],
      1,
      100,
      'shuffle',
    ]);
    expect(callsMatching(SQL.updateLayout)[0]).toEqual([1, 100, 'shuffle', [], 4768, 0]);
    expect(body.book).toMatchObject({ id: 1, chapters: expect.any(Array) });
  });

  it('keeps the skip tags of a built-in book when none are given', async () => {
    respond(...bookResponders(builtinRow), [
      SQL.fill,
      () => [{ word_count: 3052, skipped_count: 1716 }],
    ]);
    await call('POST', '/books/1/rechapter', { wordsPerChapter: 30, wordOrder: 'alphabet' });
    expect(callsMatching(SQL.fill)[0]?.[2]).toEqual(['zk', 'gk']);
  });

  it.each([
    ['original order on a built-in book', { wordsPerChapter: 50, wordOrder: 'original' }],
    [
      'the book’s own tag as skip tag',
      { wordsPerChapter: 50, wordOrder: 'frequency', skipTags: ['ielts'] },
    ],
    ['an unknown skip tag', { wordsPerChapter: 50, wordOrder: 'frequency', skipTags: ['toeic'] }],
    ['an unknown order', { wordsPerChapter: 50, wordOrder: 'random' }],
    ['a chapter size of 501', { wordsPerChapter: 501, wordOrder: 'frequency' }],
  ])('rejects %s with 400 validation_failed', async (_case, body) => {
    respond(...bookResponders(builtinRow));
    expect((await call('POST', '/books/1/rechapter', body)).body.code).toBe('validation_failed');
    expect(callsMatching(SQL.fill)).toHaveLength(0);
  });

  it('rolls back with 400 no_words when the skip tags leave nothing', async () => {
    respond(...bookResponders(builtinRow), [
      SQL.fill,
      () => [{ word_count: 0, skipped_count: 3052 }],
    ]);
    const response = await call('POST', '/books/1/rechapter', {
      wordsPerChapter: 50,
      wordOrder: 'frequency',
      skipTags: ['toefl', 'gre'],
    });
    expect(response).toMatchObject({ status: 400, body: { code: 'no_words' } });
  });

  it('merges every word of a custom book in alphabetical order', async () => {
    respond(...bookResponders(bookRow()));
    const { status } = await call('POST', '/books/7/rechapter', {
      wordsPerChapter: 5,
      wordOrder: 'alphabet',
    });
    expect(status).toBe(200);
    expect(callsMatching(SQL.insertChapters)[0]).toEqual([7, [1, 2], [null, null], [5, 2]]);
    expect(callsMatching(SQL.insertItems)[0]?.[3]).toEqual([
      'apple',
      'date',
      'fig',
      'kiwi',
      'lime',
      'pear',
      'plum',
    ]);
    expect(callsMatching(SQL.rechapterCustom)[0]).toEqual([7, 5, 'alphabet', 7]);
  });

  it('re-parses the source of a custom book with the new size, keeping blocks and titles', async () => {
    respond(...bookResponders(bookRow()));
    await call('POST', '/books/7/rechapter', { wordsPerChapter: 5, wordOrder: 'original' });
    expect(callsMatching(SQL.insertChapters)[0]).toEqual([
      7,
      [1, 2, 3],
      ['Unit 1 1', 'Unit 1 2', null],
      [5, 1, 1],
    ]);
  });

  it.each([
    ['frequency order', { wordsPerChapter: 5, wordOrder: 'frequency' }],
    ['skip tags', { wordsPerChapter: 5, wordOrder: 'alphabet', skipTags: ['zk'] }],
  ])('rejects %s on a custom book', async (_case, body) => {
    respond(...bookResponders(bookRow()));
    expect((await call('POST', '/books/7/rechapter', body)).body.code).toBe('validation_failed');
    expect(callsMatching(SQL.deleteChapters)).toHaveLength(0);
  });

  it('answers 404 for an unknown book', async () => {
    respond();
    const response = await call('POST', '/books/99/rechapter', {
      wordsPerChapter: 50,
      wordOrder: 'alphabet',
    });
    expect(response.body.code).toBe('book_not_found');
  });
});

describe('GET /books/:id/chapters/:chapterId/words', () => {
  const refs: Responder = [
    SQL.chapterRefs,
    (params) => [
      {
        book_id: params[0],
        kind: 'builtin',
        book_title: 'IELTS',
        builtin_key: 'ielts',
        chapter_id: params[1],
        position: 3,
        chapter_title: null,
      },
    ],
  ];
  const sources: Responder = [
    SQL.chapterSources,
    () =>
      ['apple', 'pear', 'plum', 'fig'].map((word, index) => ({
        word_key: word,
        headword: word,
        entry_id: null,
        custom_definition: `n. 水果${index}`,
      })),
  ];

  it('returns the chapter words with options when asked', async () => {
    respond(refs, sources);
    const { status, body } = await call('GET', '/books/1/chapters/33/words?options=1');
    expect(status).toBe(200);
    expect(body.book).toEqual({ id: 1, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' });
    expect(body.chapter).toEqual({ id: 33, position: 3 });
    const words = body.words as Array<{ wordKey: string; options?: unknown[] }>;
    expect(words.map((word) => word.wordKey)).toEqual(['apple', 'pear', 'plum', 'fig']);
    expect(words.every((word) => word.options?.length === 4)).toBe(true);
    expect(callsMatching(SQL.chapterSources)).toEqual([[33]]);
  });

  it('leaves the options out by default', async () => {
    respond(refs, sources);
    const { body } = await call('GET', '/books/1/chapters/33/words');
    expect((body.words as Array<Record<string, unknown>>).some((word) => 'options' in word)).toBe(
      false,
    );
  });

  it('answers 404 for an unknown book or a chapter of another book', async () => {
    respond();
    expect((await call('GET', '/books/9/chapters/33/words')).body.code).toBe('book_not_found');
    respond([
      SQL.chapterRefs,
      () => [
        {
          book_id: 9,
          kind: 'custom',
          book_title: 'x',
          builtin_key: null,
          chapter_id: null,
          position: null,
          chapter_title: null,
        },
      ],
    ]);
    expect((await call('GET', '/books/9/chapters/33/words')).body.code).toBe('chapter_not_found');
  });
});

describe('GET /books/:id/source', () => {
  it('returns the stored submission of a custom book', async () => {
    respond(...bookResponders(bookRow({ description: 'From class' })));
    const { status, body } = await call('GET', '/books/7/source');
    expect(status).toBe(200);
    expect(body.input).toEqual({
      title: 'My words',
      description: 'From class',
      wordsPerChapter: 5,
      chapters: storedSource.chapters,
    });
  });

  it('refuses a built-in book and answers 404 for an unknown one', async () => {
    respond(...bookResponders(builtinRow));
    expect(await call('GET', '/books/1/source')).toMatchObject({
      status: 409,
      body: { code: 'builtin_readonly' },
    });
    respond();
    expect((await call('GET', '/books/99/source')).status).toBe(404);
  });
});
