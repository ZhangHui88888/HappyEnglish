import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { PracticeWordSource } from 'src/models/practice';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { wordsRoutes } from '../../server/practice/routes/words-routes';

const { query, clientQuery, withTransaction, loadWordSourcesByKeys } = vi.hoisted(() => {
  const clientQuery = vi.fn();
  return {
    query: vi.fn(),
    clientQuery,
    withTransaction: vi.fn((operation: (client: unknown) => Promise<unknown>) =>
      operation({ query: clientQuery }),
    ),
    loadWordSourcesByKeys: vi.fn(),
  };
});
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction,
}));
vi.mock('../../server/practice/books/word-payload', () => ({
  buildLearnerWordItems: vi.fn(),
  loadWordSourcesByKeys,
}));

const ABANDON_ROW = {
  word_key: 'abandon',
  is_favorite: true,
  is_mastered: false,
  in_error_book: false,
  in_review: true,
  correct_count: 0,
  wrong_count: 0,
  streak: 0,
  review_due_date: '2026-11-28',
};

function callOf(mock: Mock, index = 0): { text: string; values: unknown[] } {
  const [text, values] = mock.mock.calls[index] ?? [];
  return { text: String(text), values: (values ?? []) as unknown[] };
}

/** Statements the transaction ran, in order (without the final state read). */
function statements(): string[] {
  return clientQuery.mock.calls.map(([text]) => String(text).split('\n')[0] ?? '');
}

async function send(
  method: 'PUT' | 'POST',
  path: string,
  body: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const request = new Request(`http://localhost/api/practice${path}`, {
    method,
    body: JSON.stringify(body),
  });
  const response = await dispatchRoutes(wordsRoutes, request).catch(practiceErrorResponse);
  if (!response) throw new Error(`no route for ${method} ${path}`);
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

beforeEach(() => {
  query.mockReset();
  clientQuery.mockReset();
  withTransaction.mockClear();
  loadWordSourcesByKeys.mockReset();
  // Every write reports one changed row; the state read returns the word's row.
  clientQuery.mockImplementation((text: string) =>
    Promise.resolve(
      text.startsWith('SELECT') ? { rows: [ABANDON_ROW], rowCount: 1 } : { rows: [], rowCount: 1 },
    ),
  );
});

describe('PUT /words/favorite', () => {
  it('saves a dictionary entry: looks it up, creates the row, sets the flag, returns the state', async () => {
    query.mockResolvedValueOnce({ rows: [{ word_key: 'abandon', headword: 'abandon' }] });
    const response = await send('PUT', '/words/favorite', { entryId: 2689, favorite: true });
    expect(response.status).toBe(200);
    expect(response.body.state).toEqual({
      wordKey: 'abandon',
      isFavorite: true,
      isMastered: false,
      inErrorBook: false,
      inReview: true,
      correctCount: 0,
      wrongCount: 0,
      streak: 0,
      reviewDueDate: '2026-11-28',
    });
    expect(callOf(query)).toEqual({
      text: 'SELECT normalized_headword AS word_key, headword FROM dictionary_entries WHERE id = $1::bigint',
      values: [2689],
    });
    expect(statements()).toEqual([
      'INSERT INTO learner_words (word_key, headword, entry_id, custom_definition)',
      'UPDATE learner_words',
      expect.stringContaining('SELECT word_key, is_favorite'),
    ]);
    expect(callOf(clientQuery, 0).values).toEqual([['abandon'], ['abandon'], [2689], [null]]);
    const update = callOf(clientQuery, 1);
    expect(update.text).toContain('SET is_favorite = $2::boolean');
    expect(update.text).toContain('WHEN is_favorite THEN COALESCE(favorited_at, now())');
    expect(update.values).toEqual(['abandon', true]);
    expect(loadWordSourcesByKeys).not.toHaveBeenCalled();
  });

  it('answers 404 word_not_found for an unknown entry id and writes nothing', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    const response = await send('PUT', '/words/favorite', { entryId: 999999999, favorite: true });
    expect(response).toEqual({
      status: 404,
      body: { error: '词典里没有这个词条', code: 'word_not_found' },
    });
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('resolves a word key through the books module (normalised first)', async () => {
    const source: PracticeWordSource = { wordKey: 'abandon', headword: 'abandon', entryId: 2689 };
    loadWordSourcesByKeys.mockResolvedValueOnce([source]);
    await send('PUT', '/words/favorite', { wordKey: ' Abandon ', favorite: true });
    expect(loadWordSourcesByKeys).toHaveBeenCalledWith(['abandon']);
    expect(callOf(clientQuery, 0).values).toEqual([['abandon'], ['abandon'], [2689], [null]]);
  });

  it('keeps the typed headword of a word nobody knows yet', async () => {
    loadWordSourcesByKeys.mockResolvedValueOnce([{ wordKey: 'hogwarts', headword: 'hogwarts' }]);
    await send('PUT', '/words/favorite', { headword: 'Hogwarts', favorite: true });
    expect(loadWordSourcesByKeys).toHaveBeenCalledWith(['hogwarts']);
    expect(callOf(clientQuery, 0).values).toEqual([['hogwarts'], ['Hogwarts'], [null], [null]]);
  });

  it('uses the known source when a headword is already in a book or the dictionary', async () => {
    loadWordSourcesByKeys.mockResolvedValueOnce([
      { wordKey: 'colour', headword: 'colour', customDefinition: '颜色' },
    ]);
    await send('PUT', '/words/favorite', { headword: 'Colour', favorite: true });
    expect(callOf(clientQuery, 0).values).toEqual([['colour'], ['colour'], [null], ['颜色']]);
  });

  it('prefers wordKey over entryId over headword', async () => {
    loadWordSourcesByKeys.mockResolvedValueOnce([{ wordKey: 'cat', headword: 'cat' }]);
    await send('PUT', '/words/favorite', {
      wordKey: 'cat',
      entryId: 2689,
      headword: 'dog',
      favorite: true,
    });
    expect(query).not.toHaveBeenCalled();
    expect(loadWordSourcesByKeys).toHaveBeenCalledWith(['cat']);
  });

  it('un-saves without creating a row', async () => {
    loadWordSourcesByKeys.mockResolvedValueOnce([{ wordKey: 'abandon', headword: 'abandon' }]);
    const response = await send('PUT', '/words/favorite', { wordKey: 'abandon', favorite: false });
    expect(response.status).toBe(200);
    expect(statements()).toEqual(['UPDATE learner_words', expect.stringContaining('SELECT')]);
    expect(callOf(clientQuery, 0).values).toEqual(['abandon', false]);
  });

  it('adds a saved word to review with a new card due on the local date', async () => {
    query.mockResolvedValueOnce({ rows: [{ word_key: 'abandon', headword: 'abandon' }] });
    await send('PUT', '/words/favorite', {
      entryId: 2689,
      favorite: true,
      addToReview: true,
      localDate: '2026-11-28',
    });
    const review = callOf(clientQuery, 2);
    expect(review.text).toContain('SET in_review = TRUE, review_card = $2::jsonb');
    expect(review.text).toContain(
      'WHERE word_key = $1::text AND NOT is_mastered AND NOT in_review',
    );
    const [wordKey, cardJson, dueAt, dueDate] = review.values;
    expect(wordKey).toBe('abandon');
    expect(dueDate).toBe('2026-11-28');
    expect(dueAt).toBeInstanceOf(Date);
    const card = JSON.parse(String(cardJson)) as Record<string, unknown>;
    expect(card).toMatchObject({ reps: 0, lapses: 0, state: 0 });
    expect(new Date(String(card.due)).getTime()).toBe((dueAt as Date).getTime());
  });

  it('ignores addToReview when the word is un-saved', async () => {
    loadWordSourcesByKeys.mockResolvedValueOnce([{ wordKey: 'abandon', headword: 'abandon' }]);
    const response = await send('PUT', '/words/favorite', {
      wordKey: 'abandon',
      favorite: false,
      addToReview: true,
    });
    expect(response.status).toBe(200);
    expect(statements()).toHaveLength(2);
  });

  it.each([
    [{ entryId: 1 }],
    [{ entryId: 1, favorite: 'yes' }],
    [{ favorite: true }],
    [{ wordKey: '   ', favorite: true }],
    [{ wordKey: 7, favorite: true }],
    [{ entryId: 0, favorite: true }],
    [{ headword: '123', favorite: true }],
    [{ entryId: 1, favorite: true, addToReview: true }],
    [{ entryId: 1, favorite: true, addToReview: true, localDate: '2026-11-31' }],
    [{ entryId: 1, favorite: true, addToReview: 'yes', localDate: '2026-11-28' }],
  ])('rejects %j with 400 validation_failed', async (body) => {
    const response = await send('PUT', '/words/favorite', body);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('validation_failed');
    expect(query).not.toHaveBeenCalled();
    expect(withTransaction).not.toHaveBeenCalled();
  });
});

describe('PUT /words/mastery', () => {
  it('marks a word as known, creating its row first', async () => {
    loadWordSourcesByKeys.mockResolvedValueOnce([
      { wordKey: 'abandon', headword: 'abandon', entryId: 2689 },
    ]);
    const response = await send('PUT', '/words/mastery', { wordKey: 'abandon', mastered: true });
    expect(response.status).toBe(200);
    expect(response.body.state).toMatchObject({ wordKey: 'abandon' });
    expect(statements()[0]).toBe(
      'INSERT INTO learner_words (word_key, headword, entry_id, custom_definition)',
    );
    const mark = callOf(clientQuery, 1);
    expect(mark.text).toContain('SET is_mastered = TRUE, mastered_at = now(), in_review = FALSE');
    expect(mark.values).toEqual([['abandon']]);
  });

  it('un-marks a dictionary entry without creating a row', async () => {
    query.mockResolvedValueOnce({ rows: [{ word_key: 'abandon', headword: 'abandon' }] });
    await send('PUT', '/words/mastery', { entryId: 2689, mastered: false });
    const unmark = callOf(clientQuery, 0);
    expect(unmark.text).toContain(
      'SET is_mastered = FALSE, mastered_at = NULL, review_card = NULL, in_review = FALSE',
    );
    expect(unmark.values).toEqual([['abandon']]);
    expect(statements()).toHaveLength(2);
  });

  it('answers 404 word_not_found for an unknown entry id', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    const response = await send('PUT', '/words/mastery', { entryId: 5, mastered: true });
    expect(response.status).toBe(404);
    expect(response.body.code).toBe('word_not_found');
  });

  it.each([
    [{ headword: 'cat', mastered: true }],
    [{ wordKey: 'cat' }],
    [{ wordKey: 'cat', mastered: 1 }],
  ])('rejects %j with 400 validation_failed', async (body) => {
    const response = await send('PUT', '/words/mastery', body);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('validation_failed');
  });
});

describe('POST /words/mastery/bulk', () => {
  it('marks every word of a chapter, creating the missing rows from the book items', async () => {
    query.mockResolvedValueOnce({
      rows: [
        { word_key: 'abandon', headword: 'abandon', entry_id: '2689', custom_definition: null },
        {
          word_key: 'hogwarts',
          headword: 'Hogwarts',
          entry_id: null,
          custom_definition: '霍格沃茨',
        },
      ],
    });
    clientQuery
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 2 });
    const response = await send('POST', '/words/mastery/bulk', { chapterId: 9, mastered: true });
    expect(response).toEqual({ status: 200, body: { updated: 2 } });
    const chapter = callOf(query);
    expect(chapter.text).toContain('LEFT JOIN word_book_items wbi ON wbi.chapter_id = c.id');
    expect(chapter.text).toContain('ORDER BY wbi.position');
    expect(chapter.values).toEqual([9]);
    expect(callOf(clientQuery, 0).values).toEqual([
      ['abandon', 'hogwarts'],
      ['abandon', 'Hogwarts'],
      [2689, null],
      [null, '霍格沃茨'],
    ]);
    expect(callOf(clientQuery, 1).values).toEqual([['abandon', 'hogwarts']]);
  });

  it('answers 404 chapter_not_found for an unknown chapter', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    const response = await send('POST', '/words/mastery/bulk', { chapterId: 404, mastered: true });
    expect(response.status).toBe(404);
    expect(response.body.code).toBe('chapter_not_found');
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('updates nothing for an empty chapter', async () => {
    query.mockResolvedValueOnce({
      rows: [{ word_key: null, headword: null, entry_id: null, custom_definition: null }],
    });
    const response = await send('POST', '/words/mastery/bulk', { chapterId: 9, mastered: true });
    expect(response.body).toEqual({ updated: 0 });
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('marks explicit keys, resolving them through the books module', async () => {
    loadWordSourcesByKeys.mockResolvedValueOnce([
      { wordKey: 'cat', headword: 'cat' },
      { wordKey: 'dog', headword: 'dog' },
    ]);
    clientQuery
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });
    const response = await send('POST', '/words/mastery/bulk', {
      wordKeys: ['Cat', 'dog', 'cat'],
      mastered: true,
    });
    expect(response.body).toEqual({ updated: 1 });
    expect(loadWordSourcesByKeys).toHaveBeenCalledWith(['cat', 'dog']);
    expect(callOf(clientQuery, 1).values).toEqual([['cat', 'dog']]);
  });

  it('un-marks explicit keys without looking them up or creating rows', async () => {
    clientQuery.mockResolvedValueOnce({ rows: [], rowCount: 2 });
    const response = await send('POST', '/words/mastery/bulk', {
      wordKeys: ['cat', 'dog'],
      mastered: false,
    });
    expect(response.body).toEqual({ updated: 2 });
    expect(loadWordSourcesByKeys).not.toHaveBeenCalled();
    expect(clientQuery).toHaveBeenCalledTimes(1);
    expect(callOf(clientQuery).text).toContain('AND is_mastered');
  });

  it.each([
    ['neither keys nor chapter', { mastered: true }],
    ['both keys and chapter', { chapterId: 9, wordKeys: ['cat'], mastered: true }],
    ['a non-numeric chapter', { chapterId: 'nine', mastered: true }],
    ['no mastered flag', { wordKeys: ['cat'] }],
    [
      '501 keys',
      { wordKeys: Array.from({ length: 501 }, (_, index) => `w${index}`), mastered: true },
    ],
  ])('rejects %s with 400 validation_failed', async (_case, body) => {
    const response = await send('POST', '/words/mastery/bulk', body);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('validation_failed');
    expect(query).not.toHaveBeenCalled();
  });
});
