import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureBuiltinBooks } from '../../server/practice/books/builtin-books';

const { query, withTransaction, endUnfinishedChapterSessions } = vi.hoisted(() => {
  const query = vi.fn();
  return {
    query,
    withTransaction: vi.fn((operation: (client: { query: typeof query }) => Promise<unknown>) =>
      operation({ query }),
    ),
    endUnfinishedChapterSessions: vi.fn(() => Promise.resolve()),
  };
});
vi.mock('../../server/database', () => ({ getPool: () => ({ query }), withTransaction }));
vi.mock('../../server/practice/sessions/session-queries', () => ({ endUnfinishedChapterSessions }));

type Rows = Array<Record<string, unknown>>;
type Responder = [RegExp, (params: unknown[]) => Rows | Promise<Rows>];

const BUILTIN_ROWS = /WHERE kind = 'builtin'/;
const MEMBER_COUNTS = /string_to_array\(w\.skip, ','\)/;
const LOCK = /pg_advisory_xact_lock/;
const INSERT_BOOK = /INSERT INTO word_books/;
const FILL = /INSERT INTO word_book_chapters/;
const UPDATE_LAYOUT = /UPDATE word_books/;
const LOCK_ROW = /FOR UPDATE/;
const DELETE_CHAPTERS = /DELETE FROM word_book_chapters/;
const PATTERN = "^[A-Za-z][A-Za-z' -]*$";
const TAGS = ['ielts', 'toefl', 'gre', 'cet6', 'cet4', 'ky', 'gk', 'zk'];

function respond(responders: Responder[]): void {
  query.mockImplementation(async (sql: string, params: unknown[] = []) => {
    const match = responders.find(([pattern]) => pattern.test(sql));
    return { rows: match ? await match[1](params) : [] };
  });
}

function callsMatching(pattern: RegExp): unknown[][] {
  return query.mock.calls.filter(([sql]) => pattern.test(String(sql))).map(([, params]) => params);
}

function counts(entries: Record<string, number>): Responder {
  return [
    MEMBER_COUNTS,
    () => Object.entries(entries).map(([tag, count]) => ({ tag, word_count: count })),
  ];
}

function existing(rows: Rows): Responder {
  return [BUILTIN_ROWS, () => rows];
}

const lockedGre = {
  id: 5,
  kind: 'builtin',
  builtin_key: 'gre',
  skip_tags: ['zk'],
  words_per_chapter: 100,
  word_order: 'alphabet',
  word_count: 10,
  studied: false,
  source: null,
};

beforeEach(() => {
  query.mockReset();
  withTransaction.mockClear();
  endUnfinishedChapterSessions.mockClear();
});

describe('ensureBuiltinBooks: creation', () => {
  it('creates every missing book that has members, one transaction per book', async () => {
    const ids = new Map(TAGS.map((tag, index) => [tag, index + 1]));
    respond([
      existing([]),
      counts({ ielts: 3052, toefl: 5335, gre: 6848, cet6: 3249, cet4: 3130, ky: 2508, gk: 2053 }),
      [INSERT_BOOK, (params) => [{ id: ids.get(String(params[0])) }]],
      [FILL, () => [{ word_count: 3052, skipped_count: 1716 }]],
    ]);
    await ensureBuiltinBooks();

    expect(callsMatching(MEMBER_COUNTS)).toEqual([
      [TAGS, ['zk,gk', 'zk,gk', 'zk,gk', 'zk,gk', 'zk', 'zk,gk', 'zk', ''], PATTERN],
    ]);
    // zk has no members (empty part of the dictionary): no book for it.
    expect(withTransaction).toHaveBeenCalledTimes(7);
    expect(callsMatching(LOCK).map(([tag]) => tag)).toEqual(TAGS.slice(0, 7));
    expect(callsMatching(INSERT_BOOK)).toContainEqual(['ielts', 'IELTS', ['zk', 'gk'], 50]);
    expect(callsMatching(INSERT_BOOK)).toContainEqual(['cet4', 'CET-4', ['zk'], 50]);
    expect(callsMatching(FILL)).toContainEqual([
      'ielts',
      PATTERN,
      ['zk', 'gk'],
      1,
      50,
      'frequency',
    ]);
    expect(callsMatching(FILL)).toContainEqual(['gk', PATTERN, ['zk'], 7, 50, 'frequency']);
    expect(callsMatching(UPDATE_LAYOUT)).toContainEqual([
      1,
      50,
      'frequency',
      ['zk', 'gk'],
      3052,
      1716,
    ]);
    expect(endUnfinishedChapterSessions).not.toHaveBeenCalled();
  });

  it('uses the GIN operators, the advisory lock and ON CONFLICT as SPEC 6.1 prescribes', async () => {
    respond([existing([]), counts({ zk: 1588 }), [INSERT_BOOK, () => [{ id: 9 }]]]);
    await ensureBuiltinBooks();
    const sql = query.mock.calls.map(([text]) => String(text));
    const memberSql = sql.find((text) => MEMBER_COUNTS.test(text)) ?? '';
    const fillSql = sql.find((text) => FILL.test(text)) ?? '';
    expect(memberSql).toContain('e.tags && $1::text[]');
    expect(fillSql).toContain('e.tags @> ARRAY[$1::text]');
    expect(`${memberSql}${fillSql}`).not.toMatch(/unnest\(e\.tags/);
    expect(fillSql).toContain('generate_series');
    expect(fillSql).toContain('row_number() OVER');
    expect(sql.find((text) => LOCK.test(text))).toContain(
      "pg_advisory_xact_lock(hashtext('practice-builtin:' || $1::text))",
    );
    expect(sql.find((text) => INSERT_BOOK.test(text))).toContain(
      'ON CONFLICT (builtin_key) DO NOTHING',
    );
  });

  it('does not fill a book another request created while waiting for the lock', async () => {
    respond([existing([]), counts({ ielts: 3052 }), [INSERT_BOOK, () => []]]);
    await ensureBuiltinBooks();
    expect(callsMatching(INSERT_BOOK)).toHaveLength(1);
    expect(callsMatching(FILL)).toHaveLength(0);
    expect(callsMatching(UPDATE_LAYOUT)).toHaveLength(0);
  });

  it('creates nothing when the dictionary is empty', async () => {
    respond([existing([]), counts({})]);
    await ensureBuiltinBooks();
    expect(withTransaction).not.toHaveBeenCalled();
  });
});

describe('ensureBuiltinBooks: rebuilding', () => {
  const studied = (tag: string, id: number) => ({
    id,
    builtin_key: tag,
    word_count: 100,
    skip_tags: [],
    studied: true,
  });

  it('skips studied books and never-studied books whose count still matches', async () => {
    respond([
      existing([
        ...TAGS.filter((tag) => tag !== 'toefl').map((tag, index) => studied(tag, index + 1)),
        { id: 20, builtin_key: 'toefl', word_count: 5335, skip_tags: ['zk', 'gk'], studied: false },
      ]),
      counts({ toefl: 5335 }),
    ]);
    await ensureBuiltinBooks();
    expect(callsMatching(MEMBER_COUNTS)).toEqual([[['toefl'], ['zk,gk'], PATTERN]]);
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('sends no count query when every book has been studied', async () => {
    respond([existing(TAGS.map((tag, index) => studied(tag, index + 1)))]);
    await ensureBuiltinBooks();
    expect(callsMatching(MEMBER_COUNTS)).toHaveLength(0);
  });

  it('rebuilds a never-studied book whose count changed, with its own layout', async () => {
    respond([
      existing([
        ...TAGS.filter((tag) => tag !== 'gre').map((tag, index) => studied(tag, index + 1)),
        { id: 5, builtin_key: 'gre', word_count: 10, skip_tags: ['zk'], studied: false },
      ]),
      counts({ gre: 7404 }),
      [LOCK_ROW, () => [lockedGre]],
      [FILL, () => [{ word_count: 7404, skipped_count: 0 }]],
    ]);
    await ensureBuiltinBooks();
    expect(callsMatching(MEMBER_COUNTS)[0]?.[1]).toEqual(['zk']);
    expect(callsMatching(LOCK)).toEqual([['gre']]);
    expect(callsMatching(LOCK_ROW)).toEqual([[5]]);
    expect(endUnfinishedChapterSessions).toHaveBeenCalledWith(5, expect.anything());
    expect(callsMatching(DELETE_CHAPTERS)).toEqual([[5]]);
    expect(callsMatching(FILL)).toEqual([['gre', PATTERN, ['zk'], 5, 100, 'alphabet']]);
    expect(callsMatching(UPDATE_LAYOUT)).toEqual([[5, 100, 'alphabet', ['zk'], 7404, 0]]);
    expect(callsMatching(INSERT_BOOK)).toHaveLength(0);
  });

  it.each([
    ['was studied meanwhile', { studied: true }],
    ['was rebuilt meanwhile', { word_count: 7404 }],
  ])('re-checks under the lock and leaves a book alone that %s', async (_case, change) => {
    respond([
      existing([
        ...TAGS.filter((tag) => tag !== 'gre').map((tag, index) => studied(tag, index + 1)),
        { id: 5, builtin_key: 'gre', word_count: 10, skip_tags: ['zk'], studied: false },
      ]),
      counts({ gre: 7404 }),
      [LOCK_ROW, () => [{ ...lockedGre, ...change }]],
    ]);
    await ensureBuiltinBooks();
    expect(callsMatching(LOCK_ROW)).toHaveLength(1);
    expect(callsMatching(DELETE_CHAPTERS)).toHaveLength(0);
    expect(callsMatching(FILL)).toHaveLength(0);
  });

  it('finishes the other books before rethrowing the first failure', async () => {
    const failure = new Error('fill failed');
    respond([
      existing([]),
      counts({ ielts: 3052, toefl: 5335, gre: 6848 }),
      [INSERT_BOOK, (params) => [{ id: TAGS.indexOf(String(params[0])) + 1 }]],
      [
        FILL,
        (params) =>
          params[0] === 'toefl' ? Promise.reject(failure) : [{ word_count: 1, skipped_count: 0 }],
      ],
    ]);
    await expect(ensureBuiltinBooks()).rejects.toBe(failure);
    expect(callsMatching(FILL).map(([tag]) => tag)).toEqual(['ielts', 'toefl', 'gre']);
    expect(callsMatching(UPDATE_LAYOUT).map(([id]) => id)).toEqual([1, 3]);
  });
});
