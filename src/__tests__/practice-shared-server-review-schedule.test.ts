import { afterEach, describe, expect, it, vi } from 'vitest';
import { newReviewCard, scheduleReview } from '../../server/practice/learner/review-schedule';

const DAY_MS = 86_400_000;
const START = new Date('2026-01-01T08:00:00.000Z');

type Scheduled = ReturnType<typeof scheduleReview>;

afterEach(() => {
  vi.restoreAllMocks();
});

function throughJson(card: unknown): unknown {
  return JSON.parse(JSON.stringify(card)) as unknown;
}

/**
 * Answers every review exactly when it falls due. With `viaJson` the card takes the same trip as
 * in production: stored as JSON after each review and read back before the next one.
 */
function answerOnTime(answers: boolean[], start = START, viaJson = false): Scheduled[] {
  let now = start;
  let card: unknown = null;
  return answers.map((isCorrect) => {
    const result = scheduleReview(viaJson ? throughJson(card) : card, isCorrect, now);
    card = result.card;
    now = result.dueAt;
    return result;
  });
}

function intervals(results: Scheduled[]): number[] {
  return results.map((result) => result.intervalDays);
}

describe('scheduleReview', () => {
  it('spaces three correct answers 3, 14 and 57 days apart and masters on the third', () => {
    const results = answerOnTime([true, true, true]);
    expect(intervals(results)).toEqual([3, 14, 57]);
    expect(results.map((result) => result.mastered)).toEqual([false, false, true]);
  });

  it('starts again at 1 day after a wrong answer: 1, 3, 8, 22', () => {
    const results = answerOnTime([false, true, true, true]);
    expect(intervals(results)).toEqual([1, 3, 8, 22]);
    expect(results.map((result) => result.mastered)).toEqual([false, false, false, true]);
  });

  it('sets the due time to now plus the interval', () => {
    const first = scheduleReview(null, true, START);
    expect(first.dueAt.getTime() - START.getTime()).toBe(3 * DAY_MS);
    const second = scheduleReview(first.card, true, first.dueAt);
    expect(second.dueAt.getTime() - first.dueAt.getTime()).toBe(14 * DAY_MS);
  });

  it('gives the same schedule whatever the time of day', () => {
    for (const start of ['2026-11-27T15:30:00.000Z', '2026-03-28T23:59:59.999Z']) {
      expect(intervals(answerOnTime([true, true, true], new Date(start)))).toEqual([3, 14, 57]);
      expect(intervals(answerOnTime([false, true, true, true], new Date(start)))).toEqual([
        1, 3, 8, 22,
      ]);
    }
  });

  it('gives the same schedule when the card is stored as JSON between reviews', () => {
    expect(intervals(answerOnTime([true, true, true], START, true))).toEqual([3, 14, 57]);
    expect(intervals(answerOnTime([false, true, true, true], START, true))).toEqual([1, 3, 8, 22]);

    const direct = answerOnTime([true, false, true, true]);
    const stored = answerOnTime([true, false, true, true], START, true);
    expect(stored.map((result) => result.dueAt.toISOString())).toEqual(
      direct.map((result) => result.dueAt.toISOString()),
    );
    expect(stored.map((result) => throughJson(result.card))).toEqual(
      direct.map((result) => throughJson(result.card)),
    );
  });

  it('returns a card that is unchanged by a JSON round trip', () => {
    const { card } = scheduleReview(null, true, START);
    const stored = throughJson(card);
    expect(throughJson(stored)).toEqual(stored);
    expect(stored).toMatchObject({ due: '2026-01-04T08:00:00.000Z', scheduled_days: 3, reps: 1 });
  });

  it('does not modify the card it was given', () => {
    const stored = throughJson(scheduleReview(null, true, START).card);
    const snapshot = throughJson(stored);
    scheduleReview(stored, false, new Date(START.getTime() + 3 * DAY_MS));
    expect(stored).toEqual(snapshot);
  });

  it('never reports mastery for a wrong answer', () => {
    const mastered = answerOnTime([true, true, true]).at(-1);
    expect(mastered?.mastered).toBe(true);
    const lapse = scheduleReview(mastered?.card, false, mastered?.dueAt ?? START);
    expect(lapse.mastered).toBe(false);
    expect(lapse.intervalDays).toBeGreaterThanOrEqual(1);
    expect(lapse.intervalDays).toBeLessThan(21);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
  ])('starts from a new card when nothing is stored yet (%s)', (_label, stored) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const result = scheduleReview(stored, true, START);
    expect(result.intervalDays).toBe(3);
    expect(result.dueAt.toISOString()).toBe('2026-01-04T08:00:00.000Z');
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ['an empty object', {}],
    ['a string', 'card'],
    ['an array', []],
    ['a card with an unreadable due date', { ...storedCard(), due: 'soon' }],
    ['a card with an unknown state', { ...storedCard(), state: 9 }],
    ['a card with a broken last review', { ...storedCard(), last_review: 'yesterday' }],
    ['a card with a missing number', { ...storedCard(), stability: null }],
  ])('starts from a new card and says so when the stored value is %s', (_label, stored) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const result = scheduleReview(stored, true, START);
    expect(result.intervalDays).toBe(3);
    expect(result.dueAt.toISOString()).toBe('2026-01-04T08:00:00.000Z');
    expect(result.mastered).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('newReviewCard', () => {
  it('is due at the given moment', () => {
    const { card, dueAt } = newReviewCard(START);
    expect(dueAt.getTime()).toBe(START.getTime());
    expect(throughJson(card)).toMatchObject({ due: START.toISOString(), reps: 0, state: 0 });
  });

  it('is scheduled like a word that was never reviewed', () => {
    const fresh = newReviewCard(START);
    expect(scheduleReview(fresh.card, true, START).intervalDays).toBe(3);
    expect(scheduleReview(throughJson(fresh.card), true, START).intervalDays).toBe(3);
    expect(scheduleReview(throughJson(fresh.card), false, START).intervalDays).toBe(1);
  });
});

/** A valid card after two correct answers, the way it is read back from the database. */
function storedCard(): Record<string, unknown> {
  return throughJson(answerOnTime([true, true]).at(-1)?.card) as Record<string, unknown>;
}
