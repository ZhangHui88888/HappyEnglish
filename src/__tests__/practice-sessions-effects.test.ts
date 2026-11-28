import { describe, expect, it } from 'vitest';
import {
  applyAttempts,
  type EffectContext,
  type LearnerProgress,
  type RecordedAttempt,
} from '../../server/practice/sessions/attempt-effects';
import { scheduleReview } from '../../server/practice/learner/review-schedule';

const DAY_MS = 86_400_000;
const NOW = new Date('2026-11-28T08:00:00.000Z');

function progress(overrides: Partial<LearnerProgress> = {}): LearnerProgress {
  return {
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    firstSeenAt: null,
    firstSeenDate: null,
    lastSeenAt: null,
    inErrorBook: false,
    lastWrongAt: null,
    lastWrongDate: null,
    lastWrongInput: null,
    lastWrongMode: null,
    lastWrongBookId: null,
    lastWrongChapterId: null,
    isMastered: false,
    masteredAt: null,
    inReview: false,
    reviewDueAt: null,
    reviewDueDate: null,
    reviewCard: null,
    reviewCount: 0,
    ...overrides,
  };
}

function context(overrides: Partial<EffectContext> = {}): EffectContext {
  return {
    kind: 'chapter',
    bookId: 1,
    chapterId: 101,
    localDate: '2026-11-28',
    now: NOW,
    ...overrides,
  };
}

const correct: RecordedAttempt = { mode: 'dictation', wordOutcome: 'correct', answer: 'apple' };
const wrong: RecordedAttempt = { mode: 'recall', wordOutcome: 'wrong', answer: 'aple' };
const loopTry: RecordedAttempt = { mode: 'dictation', wordOutcome: null, answer: 'apple' };

/** The card as it comes back from the JSONB column. */
const throughJson = (card: unknown): unknown => JSON.parse(JSON.stringify(card)) as unknown;

/**
 * Answers one outcome per review, each exactly when the previous review fell due (local date
 * moved by the same number of days), storing the card as JSON in between like the database.
 */
function answerOnTime(outcomes: boolean[], start = progress()): LearnerProgress[] {
  let state = start;
  let now = NOW;
  let localDate = '2026-11-28';
  return outcomes.map((isCorrect) => {
    state = applyAttempts(
      { ...state, reviewCard: throughJson(state.reviewCard) },
      [isCorrect ? correct : wrong],
      context({ now, localDate }),
    );
    now = state.reviewDueAt ?? now;
    localDate = state.reviewDueDate ?? localDate;
    return state;
  });
}

function daysUntilDue(state: LearnerProgress, from: Date): number {
  return Math.round(((state.reviewDueAt?.getTime() ?? 0) - from.getTime()) / DAY_MS);
}

describe('applyAttempts: seen', () => {
  it('returns the state unchanged when no attempt was inserted (a retried batch)', () => {
    const before = progress({ correctCount: 3 });
    expect(applyAttempts(before, [], context())).toBe(before);
  });

  it('marks a new word as first seen on the batch date and seen now', () => {
    const after = applyAttempts(progress(), [loopTry], context());
    expect(after.firstSeenAt).toBe(NOW);
    expect(after.firstSeenDate).toBe('2026-11-28');
    expect(after.lastSeenAt).toBe(NOW);
  });

  it('keeps an earlier first-seen time and date', () => {
    const firstSeenAt = new Date('2026-11-01T10:00:00.000Z');
    const after = applyAttempts(
      progress({ firstSeenAt, firstSeenDate: '2026-11-01' }),
      [loopTry],
      context(),
    );
    expect(after.firstSeenAt).toBe(firstSeenAt);
    expect(after.firstSeenDate).toBe('2026-11-01');
    expect(after.lastSeenAt).toBe(NOW);
  });

  it('changes nothing else for attempts without an outcome', () => {
    const before = progress({ correctCount: 2, streak: 2, inReview: true, reviewCount: 4 });
    const after = applyAttempts(before, [loopTry, { ...loopTry, mode: 'recall' }], context());
    expect({ ...after, firstSeenAt: null, firstSeenDate: null, lastSeenAt: null }).toEqual(before);
  });
});

describe('applyAttempts: correct outcome', () => {
  it('counts the answer, extends the streak and schedules the first review 3 days out', () => {
    const after = applyAttempts(progress({ correctCount: 1, streak: 1 }), [correct], context());
    expect(after.correctCount).toBe(2);
    expect(after.wrongCount).toBe(0);
    expect(after.streak).toBe(2);
    expect(after.inReview).toBe(true);
    expect(after.reviewCount).toBe(1);
    expect(after.reviewDueDate).toBe('2026-12-01');
    expect(daysUntilDue(after, NOW)).toBe(3);
    expect(after.reviewCard).toEqual(scheduleReview(null, true, NOW).card);
  });

  it('keeps the mistake book in chapter, review and favorites sessions', () => {
    for (const kind of ['chapter', 'review', 'favorites']) {
      const after = applyAttempts(progress({ inErrorBook: true }), [correct], context({ kind }));
      expect(after.inErrorBook, kind).toBe(true);
    }
  });

  it('takes the word out of the mistake book in an errors session', () => {
    const after = applyAttempts(
      progress({ inErrorBook: true, lastWrongInput: 'aple' }),
      [correct],
      context({ kind: 'errors', bookId: null, chapterId: null }),
    );
    expect(after.inErrorBook).toBe(false);
    expect(after.lastWrongInput).toBe('aple');
  });

  it('keeps a manually mastered word mastered and out of review', () => {
    const masteredAt = new Date('2026-11-01T10:00:00.000Z');
    const after = applyAttempts(
      progress({ isMastered: true, masteredAt, streak: 4 }),
      [correct],
      context(),
    );
    expect(after.isMastered).toBe(true);
    expect(after.masteredAt).toBe(masteredAt);
    expect(after.inReview).toBe(false);
    expect(after.reviewCount).toBe(1);
    expect(after.streak).toBe(5);
  });
});

describe('applyAttempts: wrong outcome', () => {
  it('counts the mistake, resets the streak and records it in the mistake book', () => {
    const after = applyAttempts(
      progress({ correctCount: 2, streak: 2 }),
      [wrong],
      context({ bookId: 5, chapterId: 55 }),
    );
    expect(after).toMatchObject({
      correctCount: 2,
      wrongCount: 1,
      streak: 0,
      inErrorBook: true,
      lastWrongAt: NOW,
      lastWrongDate: '2026-11-28',
      lastWrongInput: 'aple',
      lastWrongMode: 'recall',
      lastWrongBookId: 5,
      lastWrongChapterId: 55,
      inReview: true,
      reviewCount: 1,
      reviewDueDate: '2026-11-29',
    });
    expect(daysUntilDue(after, NOW)).toBe(1);
  });

  it('keeps the old book and chapter when the session has no book', () => {
    const after = applyAttempts(
      progress({ lastWrongBookId: 3, lastWrongChapterId: 33 }),
      [wrong],
      context({ kind: 'review', bookId: null, chapterId: null }),
    );
    expect(after.lastWrongBookId).toBe(3);
    expect(after.lastWrongChapterId).toBe(33);
  });

  it('moves book and chapter together when the session lost its chapter', () => {
    const after = applyAttempts(
      progress({ lastWrongBookId: 3, lastWrongChapterId: 33 }),
      [wrong],
      context({ bookId: 5, chapterId: null }),
    );
    expect(after.lastWrongBookId).toBe(5);
    expect(after.lastWrongChapterId).toBeNull();
  });

  it('stores no input for a choice answer without text', () => {
    const after = applyAttempts(
      progress({ lastWrongInput: 'older' }),
      [{ mode: 'listen_choice', wordOutcome: 'wrong', answer: null }],
      context(),
    );
    expect(after.lastWrongInput).toBeNull();
    expect(after.lastWrongMode).toBe('listen_choice');
  });

  it('un-masters a mastered word and puts it back into review with Again', () => {
    const [, , mastered] = answerOnTime([true, true, true]);
    expect(mastered?.isMastered).toBe(true);
    const at = mastered?.reviewDueAt ?? NOW;
    const card = throughJson(mastered?.reviewCard);
    const after = applyAttempts(
      { ...(mastered ?? progress()), reviewCard: card },
      [wrong],
      context({ now: at, localDate: '2027-03-15' }),
    );
    const again = scheduleReview(card, false, at);
    expect(after.isMastered).toBe(false);
    expect(after.masteredAt).toBeNull();
    expect(after.inReview).toBe(true);
    expect(after.reviewDueAt).toEqual(again.dueAt);
    expect(daysUntilDue(after, at)).toBe(again.intervalDays);
    expect(after.reviewCard).toEqual(again.card);
  });
});

describe('applyAttempts: review schedule over time (ts-fsrs, fixed parameters)', () => {
  it('spaces three on-time correct answers 3, 14 and 57 days and masters on the third', () => {
    const states = answerOnTime([true, true, true]);
    expect(states.map((state) => state.reviewDueDate)).toEqual([
      '2026-12-01',
      '2026-12-15',
      '2027-02-10',
    ]);
    expect(states.map((state) => state.isMastered)).toEqual([false, false, true]);
    expect(states.map((state) => state.inReview)).toEqual([true, true, false]);
    expect(states[2]?.masteredAt).toEqual(states[1]?.reviewDueAt);
    expect(states.map((state) => state.reviewCount)).toEqual([1, 2, 3]);
    expect(states[2]?.streak).toBe(3);
  });

  it('starts over at 1 day after a wrong answer: 1, 3, 8, 22, mastered on the fourth', () => {
    const states = answerOnTime([false, true, true, true]);
    const gaps = [1, 3, 8, 22];
    let date = new Date('2026-11-28T00:00:00.000Z');
    gaps.forEach((gap, index) => {
      date = new Date(date.getTime() + gap * DAY_MS);
      expect(states[index]?.reviewDueDate).toBe(date.toISOString().slice(0, 10));
    });
    expect(states.map((state) => state.isMastered)).toEqual([false, false, false, true]);
    expect(states.map((state) => state.wrongCount)).toEqual([1, 1, 1, 1]);
    expect(states.map((state) => state.streak)).toEqual([0, 1, 2, 3]);
  });

  it('counts the due date in calendar days across a year boundary', () => {
    const after = applyAttempts(progress(), [correct], context({ localDate: '2026-12-30' }));
    expect(after.reviewDueDate).toBe('2027-01-02');
  });

  it('applies several outcomes in batch order (defensive: the database allows one per word)', () => {
    const after = applyAttempts(progress(), [correct, wrong], context());
    expect(after.correctCount).toBe(1);
    expect(after.wrongCount).toBe(1);
    expect(after.streak).toBe(0);
    expect(after.reviewCount).toBe(2);
    expect(after.inErrorBook).toBe(true);
  });
});
