import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PracticeWord, PracticeWordSource, WordSessionState } from 'src/models/practice';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { sessionsRoutes } from '../../server/practice/routes/sessions-routes';
import {
  buildPracticeWords,
  loadChapterWordSources,
  loadWordSourcesByKeys,
} from '../../server/practice/books/word-payload';
import { findErrorWordKeys } from '../../server/practice/learner/error-words';
import { makePracticeWord } from './practice-fixtures';

type Rows = Array<Record<string, unknown>>;
type Handler = (params: unknown[], sql: string) => Rows;

const { handlers, query, txQuery } = vi.hoisted(() => {
  const handlers: Array<{ pattern: RegExp; handle: Handler }> = [];
  const route = async (sql: string, params: unknown[] = []) => {
    const entry = handlers.find((candidate) => candidate.pattern.test(sql));
    if (!entry) throw new Error(`unexpected SQL: ${sql}`);
    return { rows: await Promise.resolve(entry.handle(params, sql)) };
  };
  return { handlers, query: vi.fn(route), txQuery: vi.fn(route) };
});

vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: (operation: (client: unknown) => Promise<unknown>) =>
    operation({ query: txQuery }),
}));
vi.mock('../../server/practice/books/word-payload', () => ({
  loadChapterWordSources: vi.fn(),
  loadWordSourcesByKeys: vi.fn(),
  buildPracticeWords: vi.fn(),
  buildLearnerWordItems: vi.fn(),
}));
vi.mock('../../server/practice/learner/error-words', () => ({ findErrorWordKeys: vi.fn() }));

const DAY = '2026-11-28';
const SESSION_ID = 41;

function on(pattern: RegExp, handle: Handler): void {
  handlers.unshift({ pattern, handle });
}

const source = (wordKey: string, extra: Partial<PracticeWordSource> = {}): PracticeWordSource => ({
  wordKey,
  headword: wordKey,
  ...extra,
});

function sessionRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: SESSION_ID,
    kind: 'chapter',
    mode: 'dictation',
    title: 'IELTS',
    local_date: DAY,
    started_at: new Date('2026-11-28T08:00:00.000Z'),
    ended_at: null,
    active_ms: 0,
    total_items: 3,
    completed_items: 0,
    correct_items: 0,
    wrong_items: 0,
    is_completed: false,
    meta: {},
    chapter_position: 2,
    book_id: 1,
    book_kind: 'builtin',
    book_title: 'IELTS',
    builtin_key: 'ielts',
    chapter_id: 102,
    chapter_number: 2,
    chapter_title: null,
    material_id: null,
    material_title: null,
    word_keys: ['apple', 'river', 'bright'],
    ...overrides,
  };
}

/** Words without a definition, and words without options, for the mode filter. */
const noDefinition = new Set<string>();
const noOptions = new Set<string>();

function wordFor({ wordKey, headword }: PracticeWordSource): PracticeWord {
  const word = makePracticeWord({ headword, wordKey });
  if (noDefinition.has(wordKey)) return { ...word, definition: '', senses: [] };
  if (!noOptions.has(wordKey)) return word;
  const copy = { ...word };
  delete copy.options;
  return copy;
}

let inserted: unknown[] | undefined;
let stored: Rows;

function mockStorage(): void {
  stored = [];
  on(/nextval\(pg_get_serial_sequence\('practice_sessions', 'id'\)\)/, () => [{ id: SESSION_ID }]);
  on(/^INSERT INTO practice_sessions/, (params) => {
    inserted = params;
    return [];
  });
  on(/UPDATE practice_sessions s SET ended_at = now\(\)/, () => []);
  on(/^UPDATE word_books/, () => []);
  on(/JOIN word_book_chapters n/, () => [{ id: 103 }]);
  on(/FROM practice_sessions s\s+LEFT JOIN word_books/, () => stored);
}

/** The stored row the route reads back after its insert. */
function storeInsertedRow(): void {
  on(/FROM practice_sessions s\s+LEFT JOIN word_books/, () => {
    const params = inserted ?? [];
    return [
      sessionRow({
        kind: params[1],
        mode: params[2],
        title: params[3],
        book_id: params[4],
        chapter_id: params[5],
        chapter_position: params[6],
        chapter_number: params[6],
        word_keys: params[7],
        total_items: params[9],
        meta: JSON.parse(String(params[10])) as unknown,
        ...(params[4] === null ? { book_kind: null, book_title: null, builtin_key: null } : {}),
      }),
    ];
  });
}

function mockChapter(keys: string[], mastered: string[] = []): void {
  on(/FROM word_book_chapters c\s+JOIN word_books b/, () => [
    { id: 102, position: 2, book_id: 1, book_title: 'IELTS' },
  ]);
  on(/AND is_mastered/, () => mastered.map((key) => ({ word_key: key })));
  vi.mocked(loadChapterWordSources).mockResolvedValue(keys.map((key) => source(key)));
}

async function call(method: string, path: string, body?: unknown) {
  const init: RequestInit = {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
  const response = await dispatchRoutes(
    sessionsRoutes,
    new Request(`http://localhost/api/practice${path}`, init),
  ).catch(practiceErrorResponse);
  if (!response) throw new Error('no route matched');
  return {
    status: response.status,
    body: (await response.json()) as WordSessionState & { code: string },
  };
}

const startChapter = (extra: Record<string, unknown> = {}) =>
  call('POST', '/sessions', {
    kind: 'chapter',
    mode: 'dictation',
    chapterId: 102,
    localDate: DAY,
    ...extra,
  });

const wordKeysOf = (body: WordSessionState) => body.words.map((word) => word.wordKey);

beforeEach(() => {
  handlers.length = 0;
  inserted = undefined;
  noDefinition.clear();
  noOptions.clear();
  vi.mocked(buildPracticeWords).mockImplementation((sources) =>
    Promise.resolve(sources.map(wordFor)),
  );
  vi.mocked(loadWordSourcesByKeys).mockImplementation((keys) =>
    Promise.resolve(keys.map((key) => source(key))),
  );
  mockStorage();
  storeInsertedRow();
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('POST /sessions: chapter', () => {
  it('creates the session with the chapter words, skipping mastered ones', async () => {
    mockChapter(['apple', 'river', 'bright', 'quiet'], ['river']);
    const { status, body } = await startChapter();
    expect(status).toBe(201);
    expect(wordKeysOf(body)).toEqual(['apple', 'bright', 'quiet']);
    expect(body).toMatchObject({
      answered: [],
      skippedMastered: 1,
      skippedWithoutDefinition: 0,
      nextChapterId: 103,
    });
    expect(body.session).toMatchObject({
      id: SESSION_ID,
      kind: 'chapter',
      mode: 'dictation',
      title: 'IELTS',
      chapterPosition: 2,
      chapter: { id: 102, position: 2 },
      book: { id: 1, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' },
      localDate: DAY,
      totalItems: 3,
      meta: { skippedMastered: 1 },
    });
  });

  it('stores the ordered word list, the reserved id and the book refs in one transaction', async () => {
    mockChapter(['apple', 'river', 'bright']);
    await startChapter({ bookId: 1 });
    expect(inserted).toEqual([
      SESSION_ID,
      'chapter',
      'dictation',
      'IELTS',
      1,
      102,
      2,
      ['apple', 'river', 'bright'],
      DAY,
      3,
      '{}',
    ]);
    const transactional = txQuery.mock.calls.map(([sql]) => String(sql));
    expect(transactional[0]).toMatch(/UPDATE practice_sessions s SET ended_at = now\(\)/);
    expect(transactional[0]).toMatch(/s\.chapter_id = \$1/);
    expect(txQuery.mock.calls[0]?.[1]).toEqual([102, true]);
    expect(transactional[1]).toMatch(/^INSERT INTO practice_sessions/);
    expect(transactional[2]).toMatch(
      /SET in_library = TRUE, last_studied_at = now\(\), last_chapter_id = \$2/,
    );
    expect(txQuery.mock.calls[2]?.[1]).toEqual([1, 102]);
  });

  it('ends only the older sessions of the chapter that are of its own class', async () => {
    mockChapter(['apple', 'river', 'bright']);
    await startChapter();
    await startChapter({ mode: 'walkman' });
    await startChapter({ wordKeys: ['river'] });
    const ends = txQuery.mock.calls.filter(([sql]) => /SET ended_at = now\(\)/.test(String(sql)));
    expect(ends.map(([, params]) => params)).toEqual([
      [102, true],
      [102, false],
      [102, false],
    ]);
    const sql = String(ends[0]?.[0]);
    expect(sql).toMatch(/s\.kind = 'chapter' AND s\.chapter_id = \$1/);
    expect(sql).toMatch(/NOT s\.is_completed AND s\.ended_at IS NULL/);
    expect(sql).toMatch(/\(s\.kind = 'chapter' AND s\.mode <> 'walkman'[\s\S]*\) = \$2::boolean/);
    expect(sql).toMatch(/NOT \(s\.meta @> '\{"studyMode": true\}'\)\) = \$2::boolean/);
  });

  it('builds the words with options seeded by the session id from the book pool', async () => {
    mockChapter(['apple', 'river']);
    await startChapter({ mode: 'listen_choice' });
    expect(buildPracticeWords).toHaveBeenCalledWith([source('apple'), source('river')], {
      withOptions: true,
      optionPoolBookId: 1,
      optionSeed: String(SESSION_ID),
    });
  });

  it.each([
    ['smart', true],
    ['read_choice', true],
    ['dictation', false],
    ['recall', false],
    ['walkman', false],
  ])('asks for options in %s mode: %s', async (mode, withOptions) => {
    mockChapter(['apple']);
    await startChapter({ mode });
    expect(vi.mocked(buildPracticeWords).mock.calls[0]?.[1].withOptions).toBe(withOptions);
  });

  it('keeps mastered words with includeMastered', async () => {
    mockChapter(['apple', 'river'], ['river']);
    const { body } = await startChapter({ includeMastered: true });
    expect(wordKeysOf(body)).toEqual(['apple', 'river']);
    expect(body.skippedMastered).toBe(0);
    expect(query.mock.calls.some(([sql]) => /AND is_mastered/.test(String(sql)))).toBe(false);
  });

  it('answers 409 all_mastered when every word is mastered', async () => {
    mockChapter(['apple', 'river'], ['apple', 'river']);
    const { status, body } = await startChapter();
    expect(status).toBe(409);
    expect(body.code).toBe('all_mastered');
    expect(inserted).toBeUndefined();
  });

  it('answers 409 no_words_available for an empty chapter', async () => {
    mockChapter([]);
    expect((await startChapter()).body.code).toBe('no_words_available');
  });

  it('runs a subset in the order of wordKeys and marks it in meta', async () => {
    mockChapter(['apple', 'river', 'bright']);
    const { status, body } = await startChapter({ wordKeys: ['Bright', 'gone', 'apple'] });
    expect(status).toBe(201);
    expect(wordKeysOf(body)).toEqual(['bright', 'apple']);
    expect(body.session.meta).toEqual({ subset: true });
  });

  it('drops words recall cannot use and reports them', async () => {
    mockChapter(['apple', 'river', 'bright']);
    noDefinition.add('river');
    const { body } = await startChapter({ mode: 'recall' });
    expect(wordKeysOf(body)).toEqual(['apple', 'bright']);
    expect(body.skippedWithoutDefinition).toBe(1);
    expect(body.session.meta).toEqual({ skippedWithoutDefinition: 1 });
    expect(body.session.totalItems).toBe(2);
  });

  it.each(['listen_choice', 'read_choice'])('drops words without options in %s', async (mode) => {
    mockChapter(['apple', 'river']);
    noOptions.add('apple');
    const { body } = await startChapter({ mode });
    expect(wordKeysOf(body)).toEqual(['river']);
    expect(body.skippedWithoutDefinition).toBe(1);
  });

  it('keeps every word in smart, dictation and walkman', async () => {
    for (const mode of ['smart', 'dictation', 'walkman']) {
      handlers.length = 0;
      mockStorage();
      storeInsertedRow();
      mockChapter(['apple', 'river']);
      noDefinition.add('apple');
      noOptions.add('river');
      const { body } = await startChapter({ mode });
      expect(wordKeysOf(body), mode).toEqual(['apple', 'river']);
      expect(body.skippedWithoutDefinition, mode).toBe(0);
    }
  });

  it('answers 409 no_words_available when the mode can use none of the words', async () => {
    mockChapter(['apple']);
    noDefinition.add('apple');
    const { status, body } = await startChapter({ mode: 'recall' });
    expect(status).toBe(409);
    expect(body.code).toBe('no_words_available');
    expect(inserted).toBeUndefined();
  });

  it('shuffles the run when asked', async () => {
    mockChapter(['apple', 'river', 'bright']);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { body } = await startChapter({ shuffle: true });
    expect(wordKeysOf(body)).toEqual(['river', 'bright', 'apple']);
    expect(inserted?.[7]).toEqual(['river', 'bright', 'apple']);
  });

  it('answers 404 chapter_not_found for an unknown chapter or a chapter of another book', async () => {
    on(/FROM word_book_chapters c\s+JOIN word_books b/, () => []);
    expect((await startChapter()).body.code).toBe('chapter_not_found');
    mockChapter(['apple']);
    const other = await startChapter({ bookId: 2 });
    expect(other.status).toBe(404);
    expect(other.body.code).toBe('chapter_not_found');
  });

  it('answers 400 without a chapter id', async () => {
    const { status, body } = await call('POST', '/sessions', {
      kind: 'chapter',
      mode: 'dictation',
      localDate: DAY,
    });
    expect(status).toBe(400);
    expect(body.code).toBe('validation_failed');
  });

  it('omits nextChapterId on the last chapter', async () => {
    mockChapter(['apple']);
    on(/JOIN word_book_chapters n/, () => []);
    const { body } = await startChapter();
    expect('nextChapterId' in body).toBe(false);
  });
});

describe('POST /sessions: review', () => {
  const review = (extra: Record<string, unknown> = {}) =>
    call('POST', '/sessions', { kind: 'review', mode: 'dictation', localDate: DAY, ...extra });

  function mockReview(reviewedToday: number, dueNow: number, due: string[] = []): void {
    on(/reviewed_today/, () => [{ reviewed_today: reviewedToday, due_now: dueNow }]);
    on(/review_due_date <= \$1::date\s+ORDER BY review_due_date, review_due_at, word_key/, () =>
      due.map((key) => ({ word_key: key })),
    );
  }

  it('takes the most overdue words, at most min(limit, dailyLimit - reviewed today)', async () => {
    mockReview(95, 30, ['apple', 'river']);
    const { status, body } = await review({ limit: 20, dailyLimit: 100 });
    expect(status).toBe(201);
    const dueCall = query.mock.calls.find(([sql]) => /ORDER BY review_due_date/.test(String(sql)));
    expect(dueCall?.[1]).toEqual([DAY, 5]);
    expect(query.mock.calls.find(([sql]) => /reviewed_today/.test(String(sql)))?.[1]).toEqual([
      DAY,
    ]);
    expect(loadWordSourcesByKeys).toHaveBeenCalledWith(['apple', 'river']);
    expect(body.session).toMatchObject({ kind: 'review', title: '' });
    expect(body.session.book).toBeUndefined();
    expect('nextChapterId' in body).toBe(false);
    expect(inserted?.slice(3, 7)).toEqual(['', null, null, null]);
  });

  it('uses the defaults limit 50 and daily limit 100', async () => {
    mockReview(0, 80, ['apple']);
    await review();
    const dueCall = query.mock.calls.find(([sql]) => /ORDER BY review_due_date/.test(String(sql)));
    expect(dueCall?.[1]).toEqual([DAY, 50]);
  });

  it('answers 409 no_words_available when nothing is due', async () => {
    mockReview(0, 0);
    const { status, body } = await review();
    expect(status).toBe(409);
    expect(body.code).toBe('no_words_available');
  });

  it('prefers no_words_available when nothing is due and the cap is used up too', async () => {
    mockReview(100, 0);
    expect((await review()).body.code).toBe('no_words_available');
  });

  it('answers 409 review_limit_reached when words are due but the daily cap is used up', async () => {
    mockReview(100, 12, ['apple']);
    const { status, body } = await review({ dailyLimit: 100 });
    expect(status).toBe(409);
    expect(body.code).toBe('review_limit_reached');
    mockReview(120, 12, ['apple']);
    expect((await review({ dailyLimit: 100 })).body.code).toBe('review_limit_reached');
  });

  it('answers 400 for review in walkman mode', async () => {
    const { status, body } = await review({ mode: 'walkman' });
    expect(status).toBe(400);
    expect(body.code).toBe('validation_failed');
    expect(query).not.toHaveBeenCalled();
  });

  it('ends the older unfinished review sessions, never a chapter session, and touches no book', async () => {
    mockReview(0, 1, ['apple']);
    await review();
    expect(txQuery.mock.calls.map(([sql]) => String(sql))).toEqual([
      expect.stringMatching(
        /^UPDATE practice_sessions s SET ended_at = now\(\)\s+WHERE s\.kind = \$1 AND NOT s\.is_completed AND s\.ended_at IS NULL$/,
      ),
      expect.stringMatching(/^INSERT INTO practice_sessions/),
    ]);
    expect(txQuery.mock.calls[0]?.[1]).toEqual(['review']);
  });
});

describe('POST /sessions: errors and favorites', () => {
  it('uses explicit word keys as given', async () => {
    const { status, body } = await call('POST', '/sessions', {
      kind: 'errors',
      mode: 'dictation',
      localDate: DAY,
      wordKeys: ['river', 'apple'],
    });
    expect(status).toBe(201);
    expect(wordKeysOf(body)).toEqual(['river', 'apple']);
    expect(findErrorWordKeys).not.toHaveBeenCalled();
  });

  it('takes the mistake-book filter (up to 500 words) or the newest 200', async () => {
    vi.mocked(findErrorWordKeys).mockResolvedValue(['bright']);
    await call('POST', '/sessions', {
      kind: 'errors',
      mode: 'dictation',
      localDate: DAY,
      errorFilter: { bookId: 3, mode: 'recall' },
    });
    expect(findErrorWordKeys).toHaveBeenLastCalledWith({ bookId: 3, mode: 'recall' }, 500);
    const { body } = await call('POST', '/sessions', {
      kind: 'errors',
      mode: 'recall',
      localDate: DAY,
    });
    expect(findErrorWordKeys).toHaveBeenLastCalledWith({}, 200);
    expect(wordKeysOf(body)).toEqual(['bright']);
  });

  it('answers 409 no_words_available for an empty mistake book or selection', async () => {
    vi.mocked(findErrorWordKeys).mockResolvedValue([]);
    const empty = await call('POST', '/sessions', {
      kind: 'errors',
      mode: 'dictation',
      localDate: DAY,
    });
    expect(empty.status).toBe(409);
    expect(empty.body.code).toBe('no_words_available');
    const none = await call('POST', '/sessions', {
      kind: 'favorites',
      mode: 'dictation',
      localDate: DAY,
      wordKeys: [],
    });
    expect(none.body.code).toBe('no_words_available');
  });

  it.each(['errors', 'favorites'])('ends the older unfinished %s sessions first', async (kind) => {
    await call('POST', '/sessions', {
      kind,
      mode: 'dictation',
      localDate: DAY,
      wordKeys: ['apple'],
    });
    expect(txQuery.mock.calls.map(([sql, params]) => [String(sql), params])).toEqual([
      [expect.stringMatching(/SET ended_at = now\(\)\s+WHERE s\.kind = \$1 AND/), [kind]],
      [expect.stringMatching(/^INSERT INTO practice_sessions/), expect.any(Array)],
    ]);
  });

  it('takes the newest 200 saved words', async () => {
    on(/WHERE is_favorite\s+ORDER BY favorited_at DESC, word_key/, (params) => {
      expect(params).toEqual([200]);
      return [{ word_key: 'quiet' }, { word_key: 'apple' }];
    });
    const { body } = await call('POST', '/sessions', {
      kind: 'favorites',
      mode: 'read_choice',
      localDate: DAY,
    });
    expect(wordKeysOf(body)).toEqual(['quiet', 'apple']);
    expect(buildPracticeWords).toHaveBeenCalledWith(expect.any(Array), {
      withOptions: true,
      optionSeed: String(SESSION_ID),
    });
  });
});

describe('GET /sessions/:id', () => {
  function mockStored(row: Record<string, unknown>, answered: Rows = []): void {
    on(/FROM practice_sessions s\s+LEFT JOIN word_books/, (params) => {
      expect(params).toEqual([SESSION_ID]);
      return [row];
    });
    on(/FROM practice_attempts\s+WHERE session_id = \$1 AND is_first_try/, () => answered);
  }

  it('rebuilds the words from the stored keys: chapter sources first, then other records', async () => {
    mockStored(sessionRow({ word_keys: ['bright', 'apple', 'gone'] }));
    vi.mocked(loadChapterWordSources).mockResolvedValue([
      source('apple', { customDefinition: '我的苹果' }),
      source('river'),
    ]);
    vi.mocked(loadWordSourcesByKeys).mockResolvedValue([source('bright', { entryId: 9 })]);
    const { status, body } = await call('GET', `/sessions/${SESSION_ID}`);
    expect(status).toBe(200);
    expect(loadChapterWordSources).toHaveBeenCalledWith(102);
    expect(loadWordSourcesByKeys).toHaveBeenCalledWith(['bright', 'gone']);
    expect(buildPracticeWords).toHaveBeenCalledWith(
      [
        source('bright', { entryId: 9 }),
        source('apple', { customDefinition: '我的苹果' }),
        source('gone'),
      ],
      { withOptions: false, optionPoolBookId: 1, optionSeed: String(SESSION_ID) },
    );
    expect(wordKeysOf(body)).toEqual(['bright', 'apple', 'gone']);
    expect(body.nextChapterId).toBe(103);
  });

  it('returns the first tries oldest first with their outcomes, omitting nulls', async () => {
    mockStored(sessionRow(), [
      {
        word_key: 'apple',
        mode: 'dictation',
        is_correct: false,
        answer: 'aple',
        word_outcome: 'wrong',
      },
      { word_key: 'river', mode: 'dictation', is_correct: true, answer: null, word_outcome: null },
    ]);
    const { body } = await call('GET', `/sessions/${SESSION_ID}`);
    expect(body.answered).toEqual([
      {
        wordKey: 'apple',
        mode: 'dictation',
        isCorrect: false,
        answer: 'aple',
        wordOutcome: 'wrong',
      },
      { wordKey: 'river', mode: 'dictation', isCorrect: true },
    ]);
  });

  it('reports the skip counts stored in meta', async () => {
    mockStored(
      sessionRow({ meta: { skippedMastered: 4, skippedWithoutDefinition: 2, subset: true } }),
    );
    const { body } = await call('GET', `/sessions/${SESSION_ID}`);
    expect(body.skippedMastered).toBe(4);
    expect(body.skippedWithoutDefinition).toBe(2);
    expect(body.session.meta).toEqual({
      skippedMastered: 4,
      skippedWithoutDefinition: 2,
      subset: true,
    });
  });

  it('rebuilds a session whose book and chapter are gone from the other records', async () => {
    mockStored(
      sessionRow({
        kind: 'errors',
        mode: 'listen_choice',
        title: '',
        book_id: null,
        book_kind: null,
        book_title: null,
        builtin_key: null,
        chapter_id: null,
        chapter_number: null,
        chapter_position: null,
      }),
    );
    const { body } = await call('GET', `/sessions/${SESSION_ID}`);
    expect(loadChapterWordSources).not.toHaveBeenCalled();
    expect(loadWordSourcesByKeys).toHaveBeenCalledWith(['apple', 'river', 'bright']);
    expect(buildPracticeWords).toHaveBeenCalledWith(expect.any(Array), {
      withOptions: true,
      optionSeed: String(SESSION_ID),
    });
    expect(body.session.book).toBeUndefined();
    expect(body.session.chapter).toBeUndefined();
    expect('nextChapterId' in body).toBe(false);
    expect(query.mock.calls.some(([sql]) => /review_due_date/.test(String(sql)))).toBe(false);
  });

  it('reopens a review session without the words that are no longer due', async () => {
    const keys = ['apple', 'river', 'bright', 'quiet', 'stone'];
    mockStored(
      sessionRow({
        kind: 'review',
        title: '',
        local_date: '2026-11-23',
        word_keys: keys,
        meta: { knownWordKeys: ['quiet', 7] },
        book_id: null,
        book_kind: null,
        book_title: null,
        builtin_key: null,
        chapter_id: null,
        chapter_number: null,
        chapter_position: null,
      }),
      [
        {
          word_key: 'river',
          mode: 'dictation',
          is_correct: true,
          answer: null,
          word_outcome: 'correct',
        },
      ],
    );
    on(
      /WHERE word_key = ANY\(\$1::text\[\]\) AND in_review AND review_due_date <= \$2::date/,
      (params) => {
        expect(params).toEqual([keys, '2026-11-23']);
        return [{ word_key: 'stone' }, { word_key: 'apple' }];
      },
    );
    const { status, body } = await call('GET', `/sessions/${SESSION_ID}`);
    expect(status).toBe(200);
    // bright was reviewed elsewhere since; river was answered here; quiet was marked known here.
    expect(loadWordSourcesByKeys).toHaveBeenCalledWith(['apple', 'river', 'quiet', 'stone']);
    expect(wordKeysOf(body)).toEqual(['apple', 'river', 'quiet', 'stone']);
    expect(body.answered.map((step) => step.wordKey)).toEqual(['river']);
  });

  it('answers 404 session_not_found for a missing session and for an activity session', async () => {
    on(/FROM practice_sessions s\s+LEFT JOIN word_books/, () => []);
    const missing = await call('GET', '/sessions/9');
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('session_not_found');
    mockStored(sessionRow({ kind: 'typing', word_keys: [] }));
    const activity = await call('GET', `/sessions/${SESSION_ID}`);
    expect(activity.status).toBe(404);
    expect(activity.body.code).toBe('session_not_found');
  });
});
