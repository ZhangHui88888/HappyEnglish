import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LearnerWordState, PracticeWordSource } from 'src/models/practice';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { sessionsRoutes } from '../../server/practice/routes/sessions-routes';
import {
  loadChapterWordSources,
  loadWordSourcesByKeys,
} from '../../server/practice/books/word-payload';
import { ensureLearnerWords, loadLearnerStates } from '../../server/practice/learner/learner-state';
import { scheduleReview } from '../../server/practice/learner/review-schedule';

type Row = Record<string, unknown>;
type Handler = (params: unknown[], sql: string) => Row[];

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
vi.mock('../../server/practice/learner/learner-state', () => ({
  LEARNER_STATE_COLUMNS: 'word_key',
  toLearnerWordState: vi.fn(),
  loadLearnerStates: vi.fn(),
  ensureLearnerWords: vi.fn(),
  setMasteryForKeys: vi.fn(),
}));

const DAY = '2026-11-28';
const NOW = new Date('2026-11-28T08:00:00.000Z');
const DAY_MS = 86_400_000;
const SESSION_ID = 7;

/** In-memory learner_words and practice_attempts honouring both unique constraints. */
const learners = new Map<string, Row>();
const attempts: Row[] = [];
let session: Row;

function learnerRow(wordKey: string, overrides: Row = {}): Row {
  return {
    word_key: wordKey,
    headword: wordKey,
    correct_count: 0,
    wrong_count: 0,
    streak: 0,
    first_seen_at: null,
    first_seen_date: null,
    last_seen_at: null,
    in_error_book: false,
    last_wrong_at: null,
    last_wrong_date: null,
    last_wrong_input: null,
    last_wrong_mode: null,
    last_wrong_book_id: null,
    last_wrong_chapter_id: null,
    is_mastered: false,
    mastered_at: null,
    in_review: false,
    review_due_at: null,
    review_due_date: null,
    review_card: null,
    review_count: 0,
    ...overrides,
  };
}

function sessionRow(overrides: Row = {}): Row {
  return {
    id: SESSION_ID,
    kind: 'chapter',
    mode: 'dictation',
    title: 'IELTS',
    local_date: '2026-11-27',
    started_at: new Date('2026-11-27T08:00:00.000Z'),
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

/** `column[::int] AS "alias"` pairs of the lock query, so the fake returns what pg would. */
function projection(sql: string): Array<[string, string]> {
  return [...sql.matchAll(/(\w+)(?:::int)? AS "(\w+)"/g)].map((match) => [
    match[1] ?? '',
    match[2] ?? '',
  ]);
}

function installDatabase(): void {
  handlers.length = 0;
  const on = (pattern: RegExp, handle: Handler) => handlers.unshift({ pattern, handle });
  on(/FROM practice_sessions s\s+LEFT JOIN word_books/, () => [session]);
  on(/^SELECT word_key FROM learner_words WHERE word_key = ANY/, ([keys]) =>
    (keys as string[]).filter((key) => learners.has(key)).map((key) => ({ word_key: key })),
  );
  on(/FOR UPDATE/, ([keys], sql) =>
    (keys as string[])
      .filter((key) => learners.has(key))
      .sort()
      .map((key) => {
        const row = learners.get(key) ?? {};
        const projected: Row = { word_key: key, headword: row.headword };
        for (const [column, alias] of projection(sql)) projected[alias] = row[column];
        return projected;
      }),
  );
  on(/^INSERT INTO practice_attempts/, (params) => {
    const [sessionId, clientId, wordKey, , , , , outcome] = params;
    const duplicate = attempts.some(
      (row) =>
        row.session_id === sessionId &&
        (row.client_id === clientId ||
          (outcome !== null && row.word_key === wordKey && row.word_outcome !== null)),
    );
    if (duplicate) return [];
    attempts.push({
      session_id: sessionId,
      client_id: clientId,
      word_key: wordKey,
      word_outcome: outcome,
      params,
    });
    return [{ id: String(attempts.length) }];
  });
  on(/^UPDATE learner_words SET/, (params, sql) => {
    const row = learners.get(String(params[0])) ?? {};
    for (const [, column, index] of sql.matchAll(/(\w+) = \$(\d+)/g)) {
      const value = params[Number(index) - 1];
      // JSONB comes back parsed, as pg does.
      row[column ?? ''] =
        column === 'review_card' && typeof value === 'string' ? JSON.parse(value) : value;
    }
    return [];
  });
}

function stateOf(row: Row | undefined, wordKey: string): LearnerWordState {
  return {
    wordKey,
    isFavorite: false,
    isMastered: row?.is_mastered === true,
    inErrorBook: row?.in_error_book === true,
    inReview: row?.in_review === true,
    correctCount: Number(row?.correct_count ?? 0),
    wrongCount: Number(row?.wrong_count ?? 0),
    streak: Number(row?.streak ?? 0),
  };
}

async function post(body: unknown, sessionId = SESSION_ID) {
  const response = await dispatchRoutes(
    sessionsRoutes,
    new Request(`http://localhost/api/practice/sessions/${sessionId}/attempts`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).catch(practiceErrorResponse);
  if (!response) throw new Error('no route matched');
  return {
    status: response.status,
    body: (await response.json()) as { states: LearnerWordState[]; code: string },
  };
}

const attempt = (overrides: Row = {}): Row => ({
  clientId: 'c-1',
  wordKey: 'apple',
  mode: 'dictation',
  isCorrect: true,
  isFirstTry: true,
  ...overrides,
});

const wrongApple = attempt({
  isCorrect: false,
  wordOutcome: 'wrong',
  answer: 'aple',
  responseMs: 2500,
});
const rightRiver = attempt({
  clientId: 'c-2',
  wordKey: 'river',
  wordOutcome: 'correct',
  answer: 'river',
});

const updates = () =>
  txQuery.mock.calls.filter(([sql]) => /^UPDATE learner_words/.test(String(sql)));
const inserts = () =>
  txQuery.mock.calls.filter(([sql]) => /^INSERT INTO practice_attempts/.test(String(sql)));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  learners.clear();
  attempts.length = 0;
  session = sessionRow();
  installDatabase();
  vi.mocked(loadChapterWordSources).mockResolvedValue([
    { wordKey: 'apple', headword: 'Apple', entryId: 11, customDefinition: '我的苹果' },
    { wordKey: 'river', headword: 'river', entryId: 12 },
  ]);
  vi.mocked(loadWordSourcesByKeys).mockImplementation((keys) =>
    Promise.resolve(keys.map((key) => ({ wordKey: key, headword: key }))),
  );
  vi.mocked(ensureLearnerWords).mockImplementation((words: PracticeWordSource[]) => {
    for (const word of words) {
      if (!learners.has(word.wordKey)) {
        learners.set(word.wordKey, learnerRow(word.wordKey, { headword: word.headword }));
      }
    }
    return Promise.resolve();
  });
  vi.mocked(loadLearnerStates).mockImplementation((keys) =>
    Promise.resolve(new Map(keys.map((key) => [key, stateOf(learners.get(key), key)]))),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('POST /sessions/:id/attempts: one transaction', () => {
  it('creates only the missing learner rows, from the session chapter first, sorted', async () => {
    learners.set('river', learnerRow('river', { first_seen_date: '2026-11-01' }));
    session = sessionRow({ word_keys: ['bright', 'apple', 'river'] });
    const { status } = await post({
      localDate: DAY,
      attempts: [attempt({ wordKey: 'bright' }), attempt({ clientId: 'c-3' }), rightRiver],
    });
    expect(status).toBe(200);
    expect(ensureLearnerWords).toHaveBeenCalledTimes(1);
    expect(vi.mocked(ensureLearnerWords).mock.calls[0]?.[0]).toEqual([
      { wordKey: 'apple', headword: 'Apple', entryId: 11, customDefinition: '我的苹果' },
      { wordKey: 'bright', headword: 'bright' },
    ]);
    expect(vi.mocked(ensureLearnerWords).mock.calls[0]?.[1]).toEqual({ query: txQuery });
    expect(loadChapterWordSources).toHaveBeenCalledWith(102);
    expect(loadWordSourcesByKeys).toHaveBeenCalledWith(['bright']);
  });

  it('skips creating rows when every word already has one', async () => {
    learners.set('apple', learnerRow('apple'));
    await post({ localDate: DAY, attempts: [wrongApple] });
    expect(ensureLearnerWords).not.toHaveBeenCalled();
    expect(loadChapterWordSources).not.toHaveBeenCalled();
  });

  it('locks the rows of the distinct words in word_key order, all on the transaction client', async () => {
    await post({
      localDate: DAY,
      attempts: [rightRiver, wrongApple, attempt({ clientId: 'c-3', wordKey: 'river' })],
    });
    const lock = txQuery.mock.calls.find(([sql]) => /FOR UPDATE/.test(String(sql)));
    expect(String(lock?.[0])).toMatch(/ORDER BY word_key\s+FOR UPDATE/);
    expect(lock?.[1]).toEqual([['river', 'apple']]);
    expect(query).not.toHaveBeenCalled();
    const order = txQuery.mock.calls.map(([sql]) => String(sql).split(/\s+/).slice(0, 2).join(' '));
    expect(order.indexOf('SELECT word_key,')).toBeLessThan(order.indexOf('INSERT INTO'));
  });

  it('inserts every attempt with its headword, the batch date, the cut answer and clamped time', async () => {
    await post({
      localDate: DAY,
      attempts: [
        attempt({ clientId: ' c-9 ', answer: 'x'.repeat(230), responseMs: -3 }),
        attempt({ clientId: 'c-10', wordKey: 'river', isFirstTry: false, responseMs: 7_200_000 }),
      ],
    });
    expect(inserts().map(([, params]) => params)).toEqual([
      [SESSION_ID, 'c-9', 'apple', 'Apple', 'dictation', true, true, null, 'x'.repeat(200), 0, DAY],
      [SESSION_ID, 'c-10', 'river', 'river', 'dictation', true, false, null, null, 3_600_000, DAY],
    ]);
  });

  it('returns the state of every distinct word in batch order', async () => {
    const { status, body } = await post({
      localDate: DAY,
      attempts: [
        rightRiver,
        wrongApple,
        attempt({ clientId: 'c-3', wordKey: 'river', isFirstTry: false }),
      ],
    });
    expect(status).toBe(200);
    expect(body.states.map((state) => state.wordKey)).toEqual(['river', 'apple']);
    expect(loadLearnerStates).toHaveBeenCalledWith(['river', 'apple'], { query: txQuery });
    expect(body.states[1]).toMatchObject({ wrongCount: 1, inErrorBook: true, inReview: true });
  });
});

describe('POST /sessions/:id/attempts: effects', () => {
  it('records a wrong outcome: counters, mistake book with book and chapter, review tomorrow', async () => {
    learners.set('apple', learnerRow('apple', { correct_count: 2, streak: 2 }));
    await post({ localDate: DAY, attempts: [wrongApple] });
    expect(learners.get('apple')).toMatchObject({
      correct_count: 2,
      wrong_count: 1,
      streak: 0,
      in_error_book: true,
      last_wrong_at: NOW,
      last_wrong_date: DAY,
      last_wrong_input: 'aple',
      last_wrong_mode: 'dictation',
      last_wrong_book_id: 1,
      last_wrong_chapter_id: 102,
      in_review: true,
      review_count: 1,
      review_due_date: '2026-11-29',
      review_due_at: new Date('2026-11-29T08:00:00.000Z'),
      first_seen_at: NOW,
      first_seen_date: DAY,
      last_seen_at: NOW,
    });
    expect(typeof learners.get('apple')?.review_card).toBe('object');
  });

  it('records a correct outcome with the first review in 3 days', async () => {
    await post({ localDate: DAY, attempts: [rightRiver] });
    expect(learners.get('river')).toMatchObject({
      correct_count: 1,
      streak: 1,
      in_review: true,
      review_due_date: '2026-12-01',
      in_error_book: false,
    });
  });

  it('writes every date column as a YYYY-MM-DD string and the card as JSON text', async () => {
    await post({ localDate: DAY, attempts: [wrongApple] });
    const [sql, params] = updates()[0] ?? [];
    const values = Object.fromEntries(
      [...String(sql).matchAll(/(\w+) = \$(\d+)/g)].map(([, column, index]) => [
        column,
        (params as unknown[])[Number(index) - 1],
      ]),
    );
    expect(values.first_seen_date).toBe(DAY);
    expect(values.last_wrong_date).toBe(DAY);
    expect(values.review_due_date).toBe('2026-11-29');
    expect(typeof values.review_card).toBe('string');
    expect(JSON.parse(String(values.review_card))).toMatchObject({ reps: 1, lapses: 0 });
  });

  it('changes nothing when the same batch is retried', async () => {
    const batch = { localDate: DAY, attempts: [wrongApple, rightRiver] };
    await post(batch);
    const snapshot = structuredClone([...learners.entries()]);
    txQuery.mockClear();
    const retry = await post(batch);
    expect(retry.status).toBe(200);
    expect(updates()).toHaveLength(0);
    expect(attempts).toHaveLength(2);
    expect([...learners.entries()]).toEqual(snapshot);
    expect(retry.body.states.map((state: LearnerWordState) => state.wrongCount)).toEqual([1, 0]);
  });

  it('applies the new attempts of a partly retried batch only', async () => {
    await post({ localDate: DAY, attempts: [wrongApple] });
    await post({ localDate: DAY, attempts: [wrongApple, rightRiver] });
    expect(learners.get('apple')).toMatchObject({ wrong_count: 1, review_count: 1 });
    expect(learners.get('river')).toMatchObject({ correct_count: 1 });
    expect(attempts).toHaveLength(2);
  });

  it('skips a second outcome for the same word of the session, even with a new client id', async () => {
    await post({ localDate: DAY, attempts: [rightRiver] });
    const second = await post({
      localDate: DAY,
      attempts: [
        attempt({ clientId: 'c-8', wordKey: 'river', isCorrect: false, wordOutcome: 'wrong' }),
      ],
    });
    expect(second.status).toBe(200);
    expect(learners.get('river')).toMatchObject({ correct_count: 1, wrong_count: 0 });
  });

  it('lets loop tries mark the word as seen without touching counters or review', async () => {
    learners.set('apple', learnerRow('apple', { first_seen_date: '2026-11-01', streak: 3 }));
    await post({ localDate: DAY, attempts: [attempt({ isFirstTry: false, isCorrect: false })] });
    expect(learners.get('apple')).toMatchObject({
      first_seen_date: '2026-11-01',
      last_seen_at: NOW,
      streak: 3,
      wrong_count: 0,
      review_count: 0,
      in_review: false,
      in_error_book: false,
    });
  });

  it('takes a word out of the mistake book only in an errors session', async () => {
    learners.set('river', learnerRow('river', { in_error_book: true }));
    await post({ localDate: DAY, attempts: [rightRiver] });
    expect(learners.get('river')?.in_error_book).toBe(true);

    attempts.length = 0;
    session = sessionRow({
      kind: 'errors',
      title: '',
      book_id: null,
      book_kind: null,
      book_title: null,
      builtin_key: null,
      chapter_id: null,
      chapter_number: null,
      chapter_position: null,
    });
    learners.set(
      'apple',
      learnerRow('apple', {
        in_error_book: true,
        last_wrong_book_id: 3,
        last_wrong_chapter_id: 33,
      }),
    );
    await post({ localDate: DAY, attempts: [rightRiver, wrongApple] });
    expect(learners.get('river')?.in_error_book).toBe(false);
    expect(learners.get('apple')).toMatchObject({
      in_error_book: true,
      last_wrong_book_id: 3,
      last_wrong_chapter_id: 33,
    });
    expect(loadWordSourcesByKeys).not.toHaveBeenCalled();
  });

  it('un-masters a mastered word answered wrong and puts it back into review', async () => {
    learners.set(
      'apple',
      learnerRow('apple', { is_mastered: true, mastered_at: new Date('2026-11-01T08:00:00.000Z') }),
    );
    await post({ localDate: DAY, attempts: [wrongApple] });
    expect(learners.get('apple')).toMatchObject({
      is_mastered: false,
      mastered_at: null,
      in_review: true,
      review_due_date: '2026-11-29',
    });
  });

  it('masters a word whose schedule reaches 21 days and takes it out of review', async () => {
    // Two on-time Good answers (3 and 14 days) that fall due exactly now; the third gives 57 days.
    const first = scheduleReview(null, true, new Date(NOW.getTime() - 17 * DAY_MS));
    const second = scheduleReview(first.card, true, first.dueAt);
    expect(second.dueAt).toEqual(NOW);
    const card = JSON.parse(JSON.stringify(second.card)) as unknown;
    learners.set(
      'river',
      learnerRow('river', { review_card: card, in_review: true, review_count: 2, streak: 2 }),
    );
    await post({ localDate: DAY, attempts: [rightRiver] });
    expect(learners.get('river')).toMatchObject({
      is_mastered: true,
      mastered_at: NOW,
      in_review: false,
      review_count: 3,
      streak: 3,
      review_due_date: '2027-01-24',
    });
  });

  it('still accepts attempts for a completed session', async () => {
    session = sessionRow({ is_completed: true, ended_at: new Date('2026-11-27T09:00:00.000Z') });
    const { status } = await post({ localDate: DAY, attempts: [rightRiver] });
    expect(status).toBe(200);
    expect(learners.get('river')?.correct_count).toBe(1);
  });

  it('accepts both steps of a smart session', async () => {
    session = sessionRow({ mode: 'smart' });
    const { status } = await post({
      localDate: DAY,
      attempts: [
        attempt({ mode: 'listen_choice' }),
        attempt({ clientId: 'c-2', mode: 'dictation', wordOutcome: 'correct' }),
      ],
    });
    expect(status).toBe(200);
    expect(inserts()).toHaveLength(2);
  });
});

describe('POST /sessions/:id/attempts: rejected batches', () => {
  async function expectRejected(body: unknown, status: number, code: string): Promise<void> {
    const response = await post(body);
    expect(response.status).toBe(status);
    expect(response.body.code).toBe(code);
    expect(inserts()).toHaveLength(0);
    expect(updates()).toHaveLength(0);
  }

  it('answers 404 session_not_found for a missing session', async () => {
    handlers.unshift({
      pattern: /FROM practice_sessions s\s+LEFT JOIN word_books/,
      handle: () => [],
    });
    await expectRejected({ localDate: DAY, attempts: [rightRiver] }, 404, 'session_not_found');
  });

  it('answers 404 session_not_found for an activity session', async () => {
    session = sessionRow({ kind: 'listening', mode: 'marking', word_keys: [] });
    await expectRejected({ localDate: DAY, attempts: [rightRiver] }, 404, 'session_not_found');
  });

  it('answers 400 for a word that is not part of the session', async () => {
    await expectRejected(
      { localDate: DAY, attempts: [rightRiver, attempt({ clientId: 'c-5', wordKey: 'quiet' })] },
      400,
      'validation_failed',
    );
  });

  it('answers 400 for a step the session mode does not have', async () => {
    await expectRejected(
      { localDate: DAY, attempts: [attempt({ mode: 'recall' })] },
      400,
      'validation_failed',
    );
    session = sessionRow({ mode: 'walkman' });
    await expectRejected({ localDate: DAY, attempts: [rightRiver] }, 400, 'validation_failed');
  });

  it('answers 400 before opening the transaction for an invalid body', async () => {
    await expectRejected(
      { localDate: '2026-11-31', attempts: [rightRiver] },
      400,
      'validation_failed',
    );
    await expectRejected({ localDate: DAY, attempts: [] }, 400, 'validation_failed');
    expect(txQuery).not.toHaveBeenCalled();
  });
});
