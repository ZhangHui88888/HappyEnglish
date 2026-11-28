import type { PoolClient } from 'pg';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  LEARNER_STATE_COLUMNS,
  ensureLearnerWords,
  loadLearnerState,
  loadLearnerStates,
  setMasteryForKeys,
  toLearnerWordState,
} from '../../server/practice/learner/learner-state';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: vi.fn(),
}));

const clientQuery = vi.fn();
const client = { query: clientQuery } as unknown as PoolClient;

function callOf(mock: Mock, index = 0): { text: string; values: unknown[] } {
  const [text, values] = mock.mock.calls[index] ?? [];
  return { text: String(text), values: (values ?? []) as unknown[] };
}

const fullRow = {
  word_key: 'abandon',
  is_favorite: true,
  is_mastered: false,
  in_error_book: true,
  in_review: true,
  correct_count: 3,
  wrong_count: 2,
  streak: 1,
  review_due_date: '2026-12-01',
};

const zero = (wordKey: string) => ({
  wordKey,
  isFavorite: false,
  isMastered: false,
  inErrorBook: false,
  inReview: false,
  correctCount: 0,
  wrongCount: 0,
  streak: 0,
});

beforeEach(() => {
  query.mockReset();
  clientQuery.mockReset();
});

describe('LEARNER_STATE_COLUMNS', () => {
  it('lists the learner_words columns the mapper reads, without a table alias', () => {
    expect(LEARNER_STATE_COLUMNS.split(', ')).toEqual(Object.keys(fullRow));
  });
});

describe('toLearnerWordState', () => {
  it('maps every column of a row', () => {
    expect(toLearnerWordState(fullRow)).toEqual({
      wordKey: 'abandon',
      isFavorite: true,
      isMastered: false,
      inErrorBook: true,
      inReview: true,
      correctCount: 3,
      wrongCount: 2,
      streak: 1,
      reviewDueDate: '2026-12-01',
    });
  });

  it('omits reviewDueDate when the date is null', () => {
    const state = toLearnerWordState({ ...fullRow, review_due_date: null });
    expect(state).not.toHaveProperty('reviewDueDate');
    expect(state.inReview).toBe(true);
  });

  it('omits reviewDueDate when the word is no longer in review', () => {
    const state = toLearnerWordState({ ...fullRow, in_review: false });
    expect(state).not.toHaveProperty('reviewDueDate');
    expect(state.inReview).toBe(false);
  });

  it('accepts counts that arrive as strings', () => {
    const state = toLearnerWordState({ ...fullRow, correct_count: '12', wrong_count: '0' });
    expect(state.correctCount).toBe(12);
    expect(state.wrongCount).toBe(0);
  });

  it('reads missing or malformed values as false and 0', () => {
    expect(toLearnerWordState({ word_key: 'cat', streak: 'x', is_favorite: 'yes' })).toEqual(
      zero('cat'),
    );
    expect(toLearnerWordState({}).wordKey).toBe('');
  });
});

describe('loadLearnerStates', () => {
  it('runs no query for no keys', async () => {
    expect((await loadLearnerStates([])).size).toBe(0);
    expect(query).not.toHaveBeenCalled();
  });

  it('keeps the input order, drops duplicates and gives unknown keys a zero state', async () => {
    query.mockResolvedValueOnce({ rows: [fullRow] });
    const states = await loadLearnerStates(['zebra', 'abandon', 'zebra']);
    expect([...states.keys()]).toEqual(['zebra', 'abandon']);
    expect(states.get('zebra')).toEqual(zero('zebra'));
    expect(states.get('abandon')?.reviewDueDate).toBe('2026-12-01');
    expect(callOf(query)).toEqual({
      text: `SELECT ${LEARNER_STATE_COLUMNS} FROM learner_words WHERE word_key = ANY($1::text[])`,
      values: [['zebra', 'abandon']],
    });
  });

  it('uses the given client instead of the pool', async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    await loadLearnerStates(['abandon'], client);
    expect(clientQuery).toHaveBeenCalledTimes(1);
    expect(query).not.toHaveBeenCalled();
  });
});

describe('loadLearnerState', () => {
  it('returns the stored state or a zero state', async () => {
    query.mockResolvedValueOnce({ rows: [fullRow] }).mockResolvedValueOnce({ rows: [] });
    expect((await loadLearnerState('abandon')).isFavorite).toBe(true);
    expect(await loadLearnerState('cat')).toEqual(zero('cat'));
  });
});

describe('ensureLearnerWords', () => {
  it('inserts missing rows with one set-based statement; existing rows only gain a missing entry id', async () => {
    clientQuery.mockResolvedValueOnce({ rows: [], rowCount: 2 });
    await ensureLearnerWords(
      [
        { wordKey: 'abandon', headword: 'abandon', entryId: 2689 },
        { wordKey: 'hogwarts', headword: 'Hogwarts', customDefinition: '霍格沃茨' },
      ],
      client,
    );
    const { text, values } = callOf(clientQuery);
    expect(text).toContain(
      'INSERT INTO learner_words (word_key, headword, entry_id, custom_definition)',
    );
    expect(text).toContain('unnest($1::text[], $2::text[], $3::bigint[], $4::text[])');
    expect(text).toContain('LEFT JOIN dictionary_entries e ON e.id = w.entry_id');
    // A row created before the dictionary knew the word gets its entry id (R-server-6).
    expect(text).toMatch(
      /ON CONFLICT \(word_key\) DO UPDATE SET entry_id = EXCLUDED\.entry_id, updated_at = now\(\)\s+WHERE learner_words\.entry_id IS NULL AND EXCLUDED\.entry_id IS NOT NULL$/,
    );
    expect(text).not.toContain('first_seen');
    expect(values).toEqual([
      ['abandon', 'hogwarts'],
      ['abandon', 'Hogwarts'],
      [2689, null],
      [null, '霍格沃茨'],
    ]);
  });

  it('keeps the first source of a repeated key and skips empty keys', async () => {
    clientQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
    await ensureLearnerWords(
      [
        { wordKey: 'cat', headword: 'Cat', customDefinition: '猫' },
        { wordKey: '', headword: 'nothing' },
        { wordKey: 'cat', headword: 'CAT', entryId: 9 },
      ],
      client,
    );
    expect(callOf(clientQuery).values).toEqual([['cat'], ['Cat'], [null], ['猫']]);
  });

  it('falls back to the key for an empty headword and stores an empty meaning as NULL', async () => {
    clientQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
    await ensureLearnerWords([{ wordKey: 'dog', headword: '', customDefinition: '' }], client);
    expect(callOf(clientQuery).values).toEqual([['dog'], ['dog'], [null], [null]]);
  });

  it('runs nothing when no word is left', async () => {
    await ensureLearnerWords([{ wordKey: '', headword: '' }], client);
    await ensureLearnerWords([], client);
    expect(clientQuery).not.toHaveBeenCalled();
  });
});

describe('setMasteryForKeys', () => {
  it('marks only words that are not mastered yet and returns the changed rows', async () => {
    query.mockResolvedValueOnce({ rows: [], rowCount: 2 });
    expect(await setMasteryForKeys(['abandon', 'cat'], true)).toBe(2);
    const { text, values } = callOf(query);
    expect(text).toContain('SET is_mastered = TRUE, mastered_at = now(), in_review = FALSE');
    expect(text).toContain('WHERE word_key = ANY($1::text[]) AND NOT is_mastered');
    expect(values).toEqual([['abandon', 'cat']]);
  });

  it('un-marks only mastered words and clears mastered_at, the card and the review flag', async () => {
    clientQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 });
    expect(await setMasteryForKeys(['abandon'], false, client)).toBe(1);
    const { text } = callOf(clientQuery);
    expect(text).toContain(
      'SET is_mastered = FALSE, mastered_at = NULL, review_card = NULL, in_review = FALSE',
    );
    expect(text).toContain('WHERE word_key = ANY($1::text[]) AND is_mastered');
    expect(query).not.toHaveBeenCalled();
  });

  it('returns 0 without a query for no keys, and 0 when pg reports no row count', async () => {
    expect(await setMasteryForKeys([], true)).toBe(0);
    expect(query).not.toHaveBeenCalled();
    query.mockResolvedValueOnce({ rows: [], rowCount: null });
    expect(await setMasteryForKeys(['cat'], true)).toBe(0);
  });
});
