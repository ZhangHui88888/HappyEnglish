import { describe, expect, it } from 'vitest';
import { HttpError } from '../../server/http-helpers';
import { parseAttemptBatch } from '../../server/practice/sessions/attempt-input';
import {
  clampedNumber,
  optionalMeta,
  parseCounters,
  parseStartRequest,
} from '../../server/practice/sessions/session-input';

function rejection(run: () => unknown): HttpError {
  try {
    run();
  } catch (error) {
    if (error instanceof HttpError) return error;
    throw error;
  }
  throw new Error('expected a validation error');
}

function expectInvalid(run: () => unknown): void {
  const error = rejection(run);
  expect(error.status).toBe(400);
  expect(error.code).toBe('validation_failed');
}

const start = { kind: 'chapter', mode: 'dictation', localDate: '2026-11-28', chapterId: 101 };

describe('parseStartRequest', () => {
  it('fills the defaults and omits absent optional fields', () => {
    const request = parseStartRequest({ kind: 'review', mode: 'recall', localDate: '2026-11-28' });
    expect(request).toEqual({
      kind: 'review',
      mode: 'recall',
      localDate: '2026-11-28',
      limit: 50,
      dailyLimit: 100,
      shuffle: false,
      includeMastered: false,
    });
    expect(Object.keys(request)).not.toContain('bookId');
    expect(Object.keys(request)).not.toContain('wordKeys');
  });

  it('accepts ids as numbers or digit strings and keeps the flags', () => {
    expect(
      parseStartRequest({ ...start, bookId: '7', shuffle: true, includeMastered: true }),
    ).toMatchObject({ bookId: 7, chapterId: 101, shuffle: true, includeMastered: true });
  });

  it('normalises word keys, drops empty ones and keeps the first of duplicates', () => {
    const request = parseStartRequest({
      ...start,
      wordKeys: ['Apple', ' don’t ', 'apple', '', 'River'],
    });
    expect(request.wordKeys).toEqual(['apple', "don't", 'river']);
  });

  it('keeps an explicitly empty selection (it becomes 409 no_words_available later)', () => {
    expect(parseStartRequest({ ...start, wordKeys: [] }).wordKeys).toEqual([]);
  });

  it.each([
    ['an unknown kind', { kind: 'listening' }],
    ['an unknown mode', { mode: 'typing' }],
    ['a missing date', { localDate: undefined }],
    ['an impossible date', { localDate: '2026-02-29' }],
    ['a non-integer id', { chapterId: 1.5 }],
    ['a zero id', { bookId: 0 }],
    ['word keys that are not strings', { wordKeys: [1, 2] }],
    ['more than 500 word keys', { wordKeys: Array.from({ length: 501 }, (_, i) => `w${i}`) }],
    ['a limit of 0', { limit: 0 }],
    ['a limit above 200', { limit: 201 }],
    ['a daily limit below 10', { dailyLimit: 9 }],
    ['a daily limit above 500', { dailyLimit: 501 }],
    ['a shuffle that is not a boolean', { shuffle: 'yes' }],
    ['an error filter that is not an object', { errorFilter: [] }],
  ])('rejects %s', (_label, change) => {
    expectInvalid(() => parseStartRequest({ ...start, ...change }));
  });

  it('rejects review in walkman mode', () => {
    expectInvalid(() =>
      parseStartRequest({ kind: 'review', mode: 'walkman', localDate: '2026-11-28' }),
    );
  });

  it('keeps the mistake-book filter fields it can use and drops the paging ones', () => {
    const request = parseStartRequest({
      kind: 'errors',
      mode: 'dictation',
      localDate: '2026-11-28',
      errorFilter: {
        q: ' ab ',
        bookId: 3,
        chapterId: '31',
        mode: 'recall',
        minWrong: 2,
        from: '2026-11-01',
        to: '2026-11-28',
        sample: 5,
        page: 2,
        pageSize: 10,
      },
    });
    expect(request.errorFilter).toEqual({
      q: 'ab',
      bookId: 3,
      chapterId: 31,
      mode: 'recall',
      minWrong: 2,
      from: '2026-11-01',
      to: '2026-11-28',
    });
  });

  it('treats empty filter values as absent', () => {
    const request = parseStartRequest({
      kind: 'errors',
      mode: 'dictation',
      localDate: '2026-11-28',
      errorFilter: { q: '', bookId: null, from: '' },
    });
    expect(request.errorFilter).toEqual({});
  });

  it.each([[{ mode: 'smart' }], [{ from: '2026-13-01' }], [{ minWrong: 0 }], [{ bookId: 'x' }]])(
    'rejects a bad filter value %j',
    (filter) => {
      expectInvalid(() =>
        parseStartRequest({
          kind: 'errors',
          mode: 'dictation',
          localDate: '2026-11-28',
          errorFilter: filter,
        }),
      );
    },
  );
});

const attempt = {
  clientId: 'c-1',
  wordKey: 'apple',
  mode: 'dictation',
  isCorrect: true,
  isFirstTry: true,
};

describe('parseAttemptBatch', () => {
  it('maps absent optional values to null and normalises the word key', () => {
    const batch = parseAttemptBatch({
      localDate: '2026-11-28',
      attempts: [{ ...attempt, wordKey: ' Don’t ' }],
    });
    expect(batch).toEqual({
      localDate: '2026-11-28',
      attempts: [
        {
          clientId: 'c-1',
          wordKey: "don't",
          mode: 'dictation',
          isCorrect: true,
          isFirstTry: true,
          wordOutcome: null,
          answer: null,
          responseMs: null,
        },
      ],
    });
  });

  it('cuts the answer to 200 characters, counting an emoji as one character', () => {
    const emoji = '😀'.repeat(150);
    const batch = parseAttemptBatch({
      localDate: '2026-11-28',
      attempts: [
        { ...attempt, answer: 'x'.repeat(250) },
        { ...attempt, clientId: 'c-2', answer: emoji + 'y'.repeat(100) },
        { ...attempt, clientId: 'c-3', answer: emoji },
      ],
    });
    expect(batch.attempts[0]?.answer).toBe('x'.repeat(200));
    expect(Array.from(batch.attempts[1]?.answer ?? '')).toHaveLength(200);
    expect(batch.attempts[1]?.answer).toBe(emoji + 'y'.repeat(50));
    expect(batch.attempts[2]?.answer).toBe(emoji);
  });

  it('keeps an empty answer and clamps the response time to 0…3 600 000 ms', () => {
    const batch = parseAttemptBatch({
      localDate: '2026-11-28',
      attempts: [
        { ...attempt, answer: '', responseMs: -20 },
        { ...attempt, clientId: 'c-2', responseMs: 1234.6 },
        { ...attempt, clientId: 'c-3', responseMs: 9_999_999 },
      ],
    });
    expect(batch.attempts.map((item) => item.answer)).toEqual(['', null, null]);
    expect(batch.attempts.map((item) => item.responseMs)).toEqual([0, 1235, 3_600_000]);
  });

  it('accepts an outcome that agrees with the first try', () => {
    const batch = parseAttemptBatch({
      localDate: '2026-11-28',
      attempts: [
        { ...attempt, wordOutcome: 'correct' },
        { ...attempt, clientId: 'c-2', isCorrect: false, wordOutcome: 'wrong' },
      ],
    });
    expect(batch.attempts.map((item) => item.wordOutcome)).toEqual(['correct', 'wrong']);
  });

  it.each([
    ['an outcome on a loop try', { isFirstTry: false, wordOutcome: 'correct' }],
    ['a correct outcome on a wrong answer', { isCorrect: false, wordOutcome: 'correct' }],
    ['a wrong outcome on a right answer', { wordOutcome: 'wrong' }],
    ['an unknown outcome', { wordOutcome: 'skipped' }],
    ['an unknown step mode', { mode: 'smart' }],
    ['a missing client id', { clientId: undefined }],
    ['a blank client id', { clientId: '  ' }],
    ['a client id longer than 100', { clientId: 'x'.repeat(101) }],
    ['a missing word key', { wordKey: undefined }],
    ['a missing isCorrect', { isCorrect: undefined }],
    ['an isFirstTry that is not a boolean', { isFirstTry: 'true' }],
    ['an answer that is not a string', { answer: 5 }],
    ['a response time that is not a number', { responseMs: '100' }],
    ['a response time that is not finite', { responseMs: Number.NaN }],
  ])('rejects %s', (_label, change) => {
    expectInvalid(() =>
      parseAttemptBatch({ localDate: '2026-11-28', attempts: [{ ...attempt, ...change }] }),
    );
  });

  it.each([
    ['no attempts', []],
    ['51 attempts', Array.from({ length: 51 }, (_, i) => ({ ...attempt, clientId: `c${i}` }))],
    ['attempts that are not an array', { 0: attempt }],
    ['an attempt that is not an object', ['apple']],
  ])('rejects %s', (_label, attempts) => {
    expectInvalid(() => parseAttemptBatch({ localDate: '2026-11-28', attempts }));
  });

  it('accepts exactly 50 attempts', () => {
    const attempts = Array.from({ length: 50 }, (_, i) => ({ ...attempt, clientId: `c${i}` }));
    expect(parseAttemptBatch({ localDate: '2026-11-28', attempts }).attempts).toHaveLength(50);
  });

  it('rejects a batch without a real local date', () => {
    expectInvalid(() => parseAttemptBatch({ localDate: '28.11.2026', attempts: [attempt] }));
    expectInvalid(() => parseAttemptBatch({ attempts: [attempt] }));
  });
});

describe('shared field parsers', () => {
  it('clamps numbers and leaves absent values undefined', () => {
    expect(clampedNumber(undefined, 'x', 10)).toBeUndefined();
    expect(clampedNumber(null, 'x', 10)).toBeUndefined();
    expect(clampedNumber(-1, 'x', 10)).toBe(0);
    expect(clampedNumber(10.4, 'x', 10)).toBe(10);
    expect(clampedNumber(4.5, 'x', 10)).toBe(5);
    expectInvalid(() => clampedNumber('4', 'x', 10));
    expectInvalid(() => clampedNumber(Number.POSITIVE_INFINITY, 'x', 10));
  });

  it('reads only the counters that are present, each 0…1 000 000', () => {
    expect(parseCounters({ totalItems: 10, correctItems: '3', other: 4 })).toEqual({
      totalItems: 10,
      correctItems: 3,
    });
    expect(parseCounters({ wrongItems: null })).toEqual({});
    expectInvalid(() => parseCounters({ completedItems: -1 }));
    expectInvalid(() => parseCounters({ totalItems: 1_000_001 }));
  });

  it('accepts a plain meta object of up to 16 000 characters of JSON', () => {
    expect(optionalMeta(undefined)).toBeUndefined();
    expect(optionalMeta({ wpm: 40 })).toEqual({ wpm: 40 });
    expectInvalid(() => optionalMeta([1]));
    expectInvalid(() => optionalMeta('x'));
    expectInvalid(() => optionalMeta({ text: 'x'.repeat(16_000) }));
  });
});
