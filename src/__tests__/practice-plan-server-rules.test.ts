import { describe, expect, it } from 'vitest';
import { addDays } from 'src/utils/practice-dates';
import { HttpError } from '../../server/http-helpers';
import {
  dailyChapterCount,
  MAX_CHAPTER_POSITIONS,
  occursOn,
  plannedPositions,
  scheduleChapters,
  type ChapterProgress,
} from '../../server/practice/plan/plan-rules';

type OccurrenceTask = Parameters<typeof occursOn>[0];

function task(overrides: Partial<OccurrenceTask> = {}): OccurrenceTask {
  return { repeatRule: 'once', startDate: '2026-11-10', isTemplate: false, ...overrides };
}

function chapters(completed: readonly boolean[]): ChapterProgress[] {
  return completed.map((done, index) => ({ position: index + 1, completed: done }));
}

function httpError(run: () => unknown): HttpError {
  try {
    run();
  } catch (error) {
    if (error instanceof HttpError) return error;
    throw error;
  }
  throw new Error('expected an HttpError');
}

describe('occursOn', () => {
  it('shows a once task on its start date only', () => {
    const once = task({ startDate: '2026-11-10' });
    expect(occursOn(once, '2026-11-10')).toBe(true);
    expect(occursOn(once, '2026-11-09')).toBe(false);
    expect(occursOn(once, '2026-11-11')).toBe(false);
  });

  it('ignores an end date on a once task', () => {
    expect(occursOn(task({ endDate: '2026-11-20' }), '2026-11-15')).toBe(false);
  });

  it('shows a daily task from start to end, both included', () => {
    const daily = task({ repeatRule: 'daily', startDate: '2026-11-10', endDate: '2026-11-12' });
    expect(
      ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'].map((date) =>
        occursOn(daily, date),
      ),
    ).toEqual([false, true, true, true, false]);
  });

  it('keeps a daily task without end date open-ended', () => {
    const daily = task({ repeatRule: 'daily', startDate: '2026-12-30' });
    expect(occursOn(daily, '2026-12-29')).toBe(false);
    expect(occursOn(daily, '2026-12-30')).toBe(true);
    expect(occursOn(daily, '2027-01-02')).toBe(true);
    expect(occursOn(daily, '2099-12-31')).toBe(true);
  });

  it('compares across month and year boundaries as calendar dates', () => {
    const daily = task({ repeatRule: 'daily', startDate: '2026-12-31', endDate: '2027-01-01' });
    expect(occursOn(daily, '2027-01-01')).toBe(true);
    expect(occursOn(daily, '2026-12-30')).toBe(false);
    expect(occursOn(daily, '2027-01-02')).toBe(false);
  });

  it('never shows a template', () => {
    expect(occursOn(task({ isTemplate: true }), '2026-11-10')).toBe(false);
    expect(
      occursOn(
        task({ isTemplate: true, repeatRule: 'daily', startDate: '2026-01-01' }),
        '2026-11-10',
      ),
    ).toBe(false);
  });
});

describe('plannedPositions', () => {
  it('starts at the first chapter without a completed session and runs to the end', () => {
    expect(plannedPositions(chapters([true, true, false, true, false]))).toEqual([3, 4, 5]);
  });

  it('starts at chapter 1 when nothing is completed yet', () => {
    expect(plannedPositions(chapters([false, false, false]))).toEqual([1, 2, 3]);
  });

  it('lets fromChapterPosition override the progress, even for a completed chapter', () => {
    expect(plannedPositions(chapters([true, true, false, false]), 2)).toEqual([2, 3, 4]);
    expect(plannedPositions(chapters([true, true, true]), 1)).toEqual([1, 2, 3]);
  });

  it('sorts the chapters by position and keeps gaps', () => {
    const rows: ChapterProgress[] = [
      { position: 9, completed: false },
      { position: 2, completed: true },
      { position: 5, completed: false },
    ];
    expect(plannedPositions(rows)).toEqual([5, 9]);
  });

  it('rejects a starting position the book does not have', () => {
    const error = httpError(() => plannedPositions(chapters([false, false]), 3));
    expect([error.status, error.code]).toEqual([404, 'chapter_not_found']);
    expect(httpError(() => plannedPositions([], 1)).code).toBe('chapter_not_found');
  });

  it('has nothing to plan when every chapter is completed or the book is empty', () => {
    const error = httpError(() => plannedPositions(chapters([true, true])));
    expect([error.status, error.code]).toEqual([409, 'no_words_available']);
    expect(httpError(() => plannedPositions([])).code).toBe('no_words_available');
  });
});

describe('dailyChapterCount', () => {
  it('uses chaptersPerDay as given', () => {
    expect(dailyChapterCount({ chaptersPerDay: 3 }, 40, '2026-11-28')).toBe(3);
  });

  it('divides the remaining chapters by the days up to the target date, rounding up', () => {
    // 2026-11-28 … 2026-11-30 are three days.
    expect(dailyChapterCount({ targetDate: '2026-11-30' }, 10, '2026-11-28')).toBe(4);
    expect(dailyChapterCount({ targetDate: '2026-11-30' }, 9, '2026-11-28')).toBe(3);
    expect(dailyChapterCount({ targetDate: '2026-11-29' }, 5, '2026-11-28')).toBe(3);
  });

  it('plans one chapter a day when there are more days than chapters', () => {
    expect(dailyChapterCount({ targetDate: '2027-11-28' }, 10, '2026-11-28')).toBe(1);
  });

  it('counts the days by calendar date across a leap day', () => {
    // 2028-02-27 … 2028-03-01 are four days (2028-02-29 exists).
    expect(dailyChapterCount({ targetDate: '2028-03-01' }, 8, '2028-02-27')).toBe(2);
  });

  it('refuses a target date that would put more than the resource limit on one day', () => {
    const chaptersOverLimit = 2 * MAX_CHAPTER_POSITIONS + 2;
    const error = httpError(() =>
      dailyChapterCount({ targetDate: '2026-11-29' }, chaptersOverLimit, '2026-11-28'),
    );
    expect([error.status, error.code]).toEqual([400, 'validation_failed']);
    expect(
      dailyChapterCount({ targetDate: '2026-11-29' }, 2 * MAX_CHAPTER_POSITIONS, '2026-11-28'),
    ).toBe(MAX_CHAPTER_POSITIONS);
  });
});

describe('scheduleChapters', () => {
  it('gives every day chaptersPerDay chapters and the last day the rest', () => {
    expect(scheduleChapters([3, 4, 5, 6, 7], '2026-11-28', 2)).toEqual([
      { date: '2026-11-28', chapterPositions: [3, 4] },
      { date: '2026-11-29', chapterPositions: [5, 6] },
      { date: '2026-11-30', chapterPositions: [7] },
    ]);
  });

  it('moves day by day across month and year ends', () => {
    expect(scheduleChapters([1, 2, 3], '2026-12-31', 1).map((day) => day.date)).toEqual([
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('puts everything on one day when chaptersPerDay covers all positions', () => {
    expect(scheduleChapters([1, 2], '2026-11-28', 20)).toEqual([
      { date: '2026-11-28', chapterPositions: [1, 2] },
    ]);
  });

  it('never loops forever on a non-positive count', () => {
    expect(scheduleChapters([1, 2], '2026-11-28', 0)).toHaveLength(2);
  });

  it('finishes on or before the target date and covers every chapter once, in order', () => {
    for (let count = 1; count <= 40; count += 1) {
      const positions = Array.from({ length: count }, (_, index) => index + 1);
      for (let span = 1; span <= 15; span += 1) {
        const targetDate = addDays('2026-11-28', span);
        const perDay = dailyChapterCount({ targetDate }, count, '2026-11-28');
        const days = scheduleChapters(positions, '2026-11-28', perDay);
        expect(days.length).toBeLessThanOrEqual(span + 1);
        expect(days.at(-1)!.date <= targetDate).toBe(true);
        expect(days.flatMap((day) => day.chapterPositions)).toEqual(positions);
        expect(days.every((day) => day.chapterPositions.length <= perDay)).toBe(true);
        // Rounding up means one chapter fewer per day would not have been enough.
        expect(perDay === 1 || (perDay - 1) * (span + 1) < count).toBe(true);
      }
    }
  });
});
