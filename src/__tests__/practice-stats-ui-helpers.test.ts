import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import {
  columnPath,
  layoutDailyChart,
  niceMaximum,
} from 'src/pages/practice-page/stats/daily-chart-layout';
import {
  isResumableWordSession,
  isWordSession,
} from 'src/pages/practice-page/stats/recent-sessions';
import { reviewCardState } from 'src/pages/practice-page/stats/review-card-state';
import {
  STATS_RANGES,
  accuracyOf,
  durationOf,
  minutesOf,
  utcDay,
} from 'src/pages/practice-page/stats/stats-values';
import { useStatsFormat, type StatsFormat } from 'src/pages/practice-page/stats/useStatsFormat';
import { makeSession } from './practice-fixtures';
import { mountPractice, type MountedPractice } from './practice-test-utils';

let mounted: MountedPractice | undefined;
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
});

const zeros = (count: number): number[] => new Array<number>(count).fill(0);

describe('stats values', () => {
  it('offers the shortest period, a month and the longest period', () => {
    expect(STATS_RANGES).toEqual([7, 30, 90]);
  });

  it('converts durations to minutes and to a display unit', () => {
    expect(minutesOf(0)).toBe(0);
    expect(minutesOf(89_000)).toBe(1);
    expect(minutesOf(91_000)).toBe(2);
    expect(durationOf(0)).toEqual({ unit: 'seconds', count: 0 });
    expect(durationOf(40_000)).toEqual({ unit: 'seconds', count: 40 });
    expect(durationOf(59_400)).toEqual({ unit: 'seconds', count: 59 });
    expect(durationOf(59_600)).toEqual({ unit: 'minutes', count: 1 });
    expect(durationOf(125_000)).toEqual({ unit: 'minutes', count: 2 });
  });

  it('computes an accuracy only when something was answered', () => {
    expect(accuracyOf(0, 0)).toBeUndefined();
    expect(accuracyOf(3, 1)).toBe(0.75);
    expect(accuracyOf(0, 4)).toBe(0);
  });

  it('turns a local date into UTC midnight and rejects anything else', () => {
    expect(utcDay('2026-11-28')?.toISOString()).toBe('2026-11-28T00:00:00.000Z');
    expect(utcDay('2026-11-28T10:00:00Z')).toBeUndefined();
    expect(utcDay('')).toBeUndefined();
  });
});

describe('daily chart layout', () => {
  it('rounds maxima up to clean whole numbers, at least 1', () => {
    expect([0, 0.3, 1, 7, 12, 13, 40, 42, 101, 1000, 1001].map(niceMaximum)).toEqual([
      1, 1, 1, 8, 12, 15, 40, 50, 120, 1000, 1200,
    ]);
  });

  it('draws a column rounded at the top and square on the baseline', () => {
    expect(columnPath(0, 10, 20, 50)).toBe('M0 60V14Q0 10 4 10H16Q20 10 20 14V60Z');
    // A low column never gets a radius larger than its own height.
    expect(columnPath(5, 98, 10, 2)).toBe('M5 100V100Q5 98 7 98H13Q15 98 15 100V100Z');
  });

  it('gives every day a slot and a column, and zero days a stub on the baseline', () => {
    const layout = layoutDailyChart({ words: [0, 5, 0, 40], minutes: [0, 1.5, 0.2, 0] }, 400);
    expect(layout.width).toBe(400);
    expect(layout.words.columns.map((column) => column.zero)).toEqual([true, false, true, false]);
    expect(layout.minutes.columns.map((column) => column.zero)).toEqual([true, false, false, true]);
    expect(layout.words.columns.map((column) => column.slotX)).toEqual([0, 100, 200, 300]);
    expect(layout.words.max).toBe(40);
    expect(layout.minutes.max).toBe(2);
    // The largest value reaches the top gridline; a stub is 2px high.
    expect(layout.words.columns[3]?.path).toContain(`V${layout.words.top + 4}`);
    expect(layout.words.columns[0]?.path).toMatch(new RegExp(`^M\\S+ ${layout.words.baseline}V`));
    expect(layout.words.baseline - layout.words.top).toBe(layout.words.height);
    expect(layout.minutes.top).toBeGreaterThan(layout.words.baseline);
    expect(layout.axisY).toBeGreaterThan(layout.minutes.baseline);
    expect(layout.height).toBeGreaterThan(layout.axisY);
  });

  it('caps columns at 24px and keeps air between thin ones', () => {
    const wide = layoutDailyChart({ words: [1, 2, 3, 4, 5, 6, 7], minutes: zeros(7) }, 1000);
    const first = wide.words.columns[0]?.path ?? '';
    const [, left] = /^M([\d.]+)/.exec(first) ?? [];
    const [, right] = /Q([\d.]+) [\d.]+ [\d.]+ [\d.]+V[\d.]+Z$/.exec(first) ?? [];
    expect(Number(right) - Number(left)).toBeCloseTo(24, 5);

    const narrow = layoutDailyChart({ words: zeros(90).fill(3), minutes: zeros(90) }, 330);
    const slot = narrow.words.columns[0]?.slotWidth ?? 0;
    const column = narrow.words.columns[0]?.path ?? '';
    const [, x0] = /^M([\d.]+)/.exec(column) ?? [];
    const [, x1] = /Q([\d.]+) [\d.]+ [\d.]+ [\d.]+V[\d.]+Z$/.exec(column) ?? [];
    // At least 2px of air per slot (paths are rounded to 0.01px).
    expect(slot - (Number(x1) - Number(x0))).toBeGreaterThan(1.98);
  });

  it('labels the newest day and every n-th day before it, anchored inside the chart', () => {
    const week = layoutDailyChart({ words: zeros(7), minutes: zeros(7) }, 700);
    expect(week.ticks.map((tick) => tick.index)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(week.ticks.every((tick) => tick.anchor === 'middle')).toBe(true);

    const quarter = layoutDailyChart({ words: zeros(90), minutes: zeros(90) }, 330);
    const indexes = quarter.ticks.map((tick) => tick.index);
    expect(indexes.at(-1)).toBe(89);
    expect(indexes).toEqual([14, 29, 44, 59, 74, 89]);
    expect(quarter.ticks.at(-1)).toMatchObject({ x: 330, anchor: 'end' });

    const cramped = layoutDailyChart({ words: zeros(7), minutes: zeros(7) }, 160);
    expect(cramped.ticks).toEqual([
      { index: 0, x: 0, anchor: 'start' },
      { index: 3, x: 80, anchor: 'middle' },
      { index: 6, x: 160, anchor: 'end' },
    ]);
  });

  it('never lays out a chart narrower than its minimum width', () => {
    expect(layoutDailyChart({ words: [1], minutes: [1] }, 0).width).toBe(160);
  });
});

describe('review card state', () => {
  const summary = { inReview: 50, dueNow: 12, reviewedToday: 20, remainingToday: 80 };

  it('is ready with every due word the limit allows, at most one session’s maximum', () => {
    expect(reviewCardState(summary)).toEqual({ status: 'ready', sessionSize: 12 });
    expect(reviewCardState({ ...summary, dueNow: 30, remainingToday: 10 })).toEqual({
      status: 'ready',
      sessionSize: 10,
    });
    expect(reviewCardState({ ...summary, dueNow: 500, remainingToday: 400 })).toEqual({
      status: 'ready',
      sessionSize: 200,
    });
  });

  it('tells "nothing due" from "daily limit reached", nothing due winning', () => {
    expect(reviewCardState({ ...summary, remainingToday: 0 }).status).toBe('limitReached');
    expect(reviewCardState({ ...summary, dueNow: 0, nextDueDate: '2026-12-02' }).status).toBe(
      'nothingDue',
    );
    expect(reviewCardState({ ...summary, dueNow: 0, remainingToday: 0 }).status).toBe('nothingDue');
    expect(reviewCardState({ ...summary, dueNow: 0, inReview: 0 })).toEqual({
      status: 'noneInReview',
      sessionSize: 0,
    });
  });
});

describe('recent sessions', () => {
  it('reopens only unfinished word sessions', () => {
    expect(isResumableWordSession(makeSession())).toBe(true);
    expect(isResumableWordSession(makeSession({ kind: 'review' }))).toBe(true);
    expect(isResumableWordSession(makeSession({ isCompleted: true }))).toBe(false);
    expect(isResumableWordSession(makeSession({ endedAt: '2026-11-27T09:00:00.000Z' }))).toBe(
      false,
    );
    expect(isResumableWordSession(makeSession({ kind: 'typing' }))).toBe(false);
    expect(isWordSession(makeSession({ kind: 'favorites' }))).toBe(true);
    expect(isWordSession(makeSession({ kind: 'drill' }))).toBe(false);
  });
});

describe('useStatsFormat', () => {
  function formatIn(locale: string): StatsFormat {
    let format: StatsFormat | undefined;
    const Probe = defineComponent({
      setup() {
        format = useStatsFormat();
        return () => h('div');
      },
    });
    mounted = mountPractice(Probe, { locale });
    if (!format) throw new Error('format not created');
    return format;
  }

  it('writes counts, minutes, durations and percentages in the UI language', () => {
    const format = formatIn('en-US');
    expect(format.count(1234)).toBe('1,234');
    expect(format.minutes(1087 * 60_000)).toBe('1,087');
    expect(format.duration(40_000)).toBe('40 s');
    expect(format.duration(125_000)).toBe('2 min');
    expect(format.percent(0.756)).toBe('76%');
  });

  it('writes local dates as calendar days and timestamps in the browser zone', () => {
    const format = formatIn('en-US');
    expect(format.day('2026-11-28')).toBe('Sat, Nov 28');
    expect(format.day('2026-11-28', 'axis')).toBe('11/28');
    expect(format.dayRange('2026-11-22', '2026-11-28')).toMatch(/^Nov 22\s–\s28$/u);
    expect(format.day('not a date')).toBe('not a date');
    expect(format.dayRange('2026-11-22', 'bad')).toBe('bad');
    expect(format.timestamp('bad')).toBe('bad');
    expect(format.timestamp('2026-11-28T08:30:00.000Z')).toMatch(/^Nov 2[78], \d{2}:\d{2}/u);
  });

  it('follows the UI language', () => {
    const format = formatIn('de-DE');
    expect(format.count(1234)).toBe('1.234');
    expect(format.day('2026-11-28', 'axis')).toBe('28.11.');
    expect(format.duration(125_000)).toBe('2 Min.');
  });
});
