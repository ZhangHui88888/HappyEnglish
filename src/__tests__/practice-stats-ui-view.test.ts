import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import messages from 'src/i18n';
import type { DailyStat, PracticeSession, StatsOverview } from 'src/models/practice';
import PracticeStatsView from 'src/pages/practice-page/views/PracticeStatsView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { addDays } from 'src/utils/practice-dates';
import { makeSession } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const EN = messages['en-US'].practice;
const TODAY = '2026-11-28';
const MINUTE = 60_000;

let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

function day(date: string, overrides: Partial<DailyStat> = {}): DailyStat {
  return {
    date,
    words: 0,
    newWords: 0,
    attempts: 0,
    correct: 0,
    activeMs: 0,
    sessions: 0,
    ...overrides,
  };
}

/** A zero-filled window ending today, with activity today and two days before. */
function overview(days = 7): StatsOverview {
  const daily = Array.from({ length: days }, (_unused, index) =>
    day(addDays(TODAY, index - days + 1)),
  );
  const today = day(TODAY, {
    words: 12,
    newWords: 3,
    attempts: 10,
    correct: 8,
    activeMs: 25 * MINUTE,
    sessions: 2,
  });
  daily[days - 1] = today;
  daily[days - 3] = day(addDays(TODAY, -2), {
    words: 40,
    newWords: 10,
    attempts: 40,
    correct: 30,
    activeMs: 50 * MINUTE,
    sessions: 1,
  });
  return {
    today,
    totals: { words: 1234, activeMs: 1087 * MINUTE, sessions: 30, activeDays: 12 },
    streakDays: 1,
    daily,
    byKind: [
      { kind: 'chapter', activeMs: 60 * MINUTE, sessions: 2 },
      { kind: 'listening', activeMs: 15 * MINUTE, sessions: 1 },
    ],
    counts: {
      errors: 23,
      sentenceErrors: 4,
      favorites: 15,
      mastered: 40,
      familiar: 12,
      inReview: 527,
      dueNow: 9,
    },
  };
}

const ENDED = '2026-11-27T09:00:00.000Z';

function recentSessions(): PracticeSession[] {
  return [
    makeSession({ id: 7, mode: 'recall', activeMs: 90_000, correctItems: 6, wrongItems: 2 }),
    makeSession({
      id: 8,
      kind: 'review',
      title: '',
      activeMs: 40_000,
      isCompleted: true,
      endedAt: ENDED,
    }),
    makeSession({
      id: 9,
      kind: 'listening',
      mode: 'marking',
      title: '',
      material: { id: 3, title: 'The Hobbit, chapter 1' },
      activeMs: 600_000,
      isCompleted: true,
      endedAt: ENDED,
    }),
    makeSession({ id: 10, kind: 'typing', mode: 'game', title: '', endedAt: ENDED }),
    makeSession({ id: 11, mode: 'dictation', endedAt: ENDED, correctItems: 1, wrongItems: 1 }),
  ];
}

// A block body: a function returned from beforeEach would be run as the test's teardown.
beforeEach(() => {
  vi.mocked(PracticeApi.getStats).mockReset();
  vi.mocked(PracticeApi.listSessions).mockReset();
  vi.mocked(PracticeApi.getReviewSummary).mockReset();
  vi.mocked(PracticeApi.getStats).mockResolvedValue(overview());
  vi.mocked(PracticeApi.listSessions).mockResolvedValue({ sessions: recentSessions() });
  vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue({
    inReview: 527,
    dueNow: 9,
    reviewedToday: 0,
    remainingToday: 100,
  });
  warn = vi.spyOn(console, 'warn');
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  warn.mockRestore();
});

async function mountView(locale?: string): Promise<MountedPractice> {
  mounted = mountPractice(PracticeStatsView, {
    route: { path: '/practice/stats' },
    ...(locale ? { locale } : {}),
  });
  await flushPromises();
  return mounted;
}

const text = (node: Element | null | undefined): string => node?.textContent?.trim() ?? '';
const texts = (host: HTMLElement, selector: string): string[] =>
  [...host.querySelectorAll(selector)].map((node) => text(node));
const tile = (host: HTMLElement, key: string, part: 'value' | 'hint'): string =>
  text(host.querySelector(`[data-tile="${key}"] .stats-tiles__${part}`));

function frameworkWarnings(): string[] {
  return warn.mock.calls
    .map((call) => String(call[0]))
    .filter((message) => message.includes('[intlify]') || message.includes('[Vue warn]'));
}

describe('PracticeStatsView', () => {
  it('shows the loading state of the overview', () => {
    vi.mocked(PracticeApi.getStats).mockReturnValue(new Promise(() => undefined));
    mounted = mountPractice(PracticeStatsView);
    expect(
      mounted.host.querySelector('.practice-stats > .practice-async-state--loading'),
    ).not.toBeNull();
    expect(mounted.host.querySelector('.stats-tiles')).toBeNull();
  });

  it('renders the review card, the tiles, the activity, the counters and the sessions', async () => {
    const { host } = await mountView();

    expect(PracticeApi.getStats).toHaveBeenCalledWith({ days: 7 });
    expect(PracticeApi.listSessions).toHaveBeenCalledWith({ limit: 20 });
    expect(host.querySelector('.practice-review-card')).not.toBeNull();
    expect(tile(host, 'todayWords', 'value')).toBe('12');
    expect(tile(host, 'todayWords', 'hint')).toBe('New: 3');
    expect(tile(host, 'todayMinutes', 'value')).toBe('25');
    expect(tile(host, 'streak', 'value')).toBe('1');
    expect(tile(host, 'totalWords', 'value')).toBe('1,234');
    expect(tile(host, 'totalMinutes', 'value')).toBe('1,087');
    expect(tile(host, 'activeDays', 'value')).toBe('12');
    expect(host.querySelector('.stats-activity')?.textContent).toContain(EN.stats.activity.title);
    expect(frameworkWarnings()).toEqual([]);
  });

  it('draws one column per day in both panels, keeping zero days visible', async () => {
    const { host } = await mountView();

    const words = host.querySelectorAll('.stats-plot__panel--words .stats-plot__column');
    const minutes = host.querySelectorAll('.stats-plot__panel--minutes .stats-plot__column');
    expect(words).toHaveLength(7);
    expect(minutes).toHaveLength(7);
    expect(host.querySelectorAll('.stats-plot__panel--words .stats-plot__bar--zero')).toHaveLength(
      5,
    );
    expect(texts(host, '.stats-plot__panel--words title').at(-1)).toBe('Sat, Nov 28 · Words: 12');
    expect(texts(host, '.stats-plot__panel--minutes title').at(-1)).toBe(
      'Sat, Nov 28 · Minutes: 25',
    );
    expect(texts(host, '.stats-plot__panel--words title')[0]).toBe('Sun, Nov 22 · Words: 0');
    expect(texts(host, '.stats-plot__tick').at(-1)).toBe('11/28');
    expect(texts(host, '.stats-plot__caption')).toEqual(['Words', '40', 'Minutes', '50']);
    expect(host.querySelector('svg')?.getAttribute('aria-label')).toMatch(
      /^Words and minutes of practice per day, Nov 22\s–\s28$/u,
    );
  });

  it('keeps a table twin of the chart that the user can show', async () => {
    const { host } = await mountView();
    const table = host.querySelector('.stats-table');
    expect(table?.classList).toContain('stats-table--hidden');
    const rows = host.querySelectorAll('.stats-table tbody tr');
    expect(rows).toHaveLength(7);
    expect(texts(host, '.stats-table tbody tr:first-child > *')).toEqual([
      'Sat, Nov 28',
      '12',
      '3',
      '25',
      '2',
      '80%',
    ]);
    expect(texts(host, '.stats-table tbody tr:nth-child(2) > *').at(-1)).toBe('—');

    const toggle = [...host.querySelectorAll<HTMLButtonElement>('.stats-chart__header button')][0];
    expect(text(toggle)).toBe('Show table');
    toggle?.click();
    await flushPromises();
    expect(table?.classList).not.toContain('stats-table--hidden');
    expect(text(toggle)).toBe('Hide table');
    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
  });

  it('reads out the day under the pointer and the newest day otherwise', async () => {
    const { host } = await mountView();
    const readout = (): string => text(host.querySelector('.stats-chart__readout'));
    expect(readout()).toContain('Sat, Nov 28');
    expect(readout()).toContain('Words 12');

    const svg = host.querySelector('svg');
    if (!svg) throw new Error('chart not rendered');
    svg.getBoundingClientRect = () => new DOMRect(0, 0, 700, 240);
    svg.dispatchEvent(new MouseEvent('pointermove', { clientX: 450, bubbles: true }));
    await flushPromises();
    expect(readout()).toContain('Thu, Nov 26');
    expect(readout()).toContain('Words 40');
    expect(readout()).toContain('New words 10');
    expect(readout()).toContain('Minutes 50');
    expect(
      host.querySelectorAll('.stats-plot__panel--words .stats-plot__column')[4]?.classList,
    ).toContain('stats-plot__column--active');

    svg.dispatchEvent(new MouseEvent('pointerleave'));
    await flushPromises();
    expect(readout()).toContain('Sat, Nov 28');
  });

  it('refetches the overview for another period and keeps the old figures meanwhile', async () => {
    const { host } = await mountView();
    const options = [...host.querySelectorAll<HTMLButtonElement>('.stats-range__option')];
    expect(options.map((option) => text(option))).toEqual(['7 days', '30 days', '90 days']);
    expect(options[0]?.getAttribute('aria-pressed')).toBe('true');

    let resolve: (value: StatsOverview) => void = () => undefined;
    vi.mocked(PracticeApi.getStats).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    options[1]?.click();
    await flushPromises();
    expect(PracticeApi.getStats).toHaveBeenLastCalledWith({ days: 30 });
    expect(host.querySelector('.practice-stats__overview--refreshing')).not.toBeNull();
    expect(tile(host, 'todayWords', 'value')).toBe('12');

    resolve(overview(30));
    await flushPromises();
    expect(host.querySelector('.practice-stats__overview--refreshing')).toBeNull();
    expect(host.querySelectorAll('.stats-plot__panel--words .stats-plot__column')).toHaveLength(30);
    expect(
      host.querySelector('.stats-range__option[aria-pressed="true"]')?.textContent?.trim(),
    ).toBe('30 days');
  });

  it('shows a failed overview with a retry, never as empty figures', async () => {
    vi.mocked(PracticeApi.getStats).mockRejectedValueOnce(new ApiError('', 0, 'network'));
    const { host } = await mountView();
    const failure = host.querySelector('.practice-stats > .practice-async-state--error');
    expect(text(failure)).toContain(EN.apiErrors.network);
    expect(host.querySelector('.stats-tiles')).toBeNull();
    expect(host.querySelector('.stats-recent__list')).not.toBeNull();

    failure?.querySelector('button')?.click();
    await flushPromises();
    expect(PracticeApi.getStats).toHaveBeenCalledTimes(2);
    expect(tile(host, 'todayWords', 'value')).toBe('12');
  });

  it('lists the time per activity as ranked bars, or says that there was none', async () => {
    const { host, unmount } = await mountView();
    expect(texts(host, '.stats-kinds__name')).toEqual(['Chapter practice', 'Intensive listening']);
    expect(text(host.querySelector('[data-kind="chapter"] .stats-kinds__figures'))).toContain(
      '60 min',
    );
    expect(text(host.querySelector('[data-kind="listening"] .stats-kinds__figures'))).toContain(
      'Sessions: 1',
    );
    const fills = [...host.querySelectorAll<HTMLElement>('.stats-kinds__fill')];
    expect(fills.map((fill) => fill.style.width)).toEqual(['100%', '25%']);
    unmount();

    vi.mocked(PracticeApi.getStats).mockResolvedValue({ ...overview(), byKind: [] });
    const empty = await mountView();
    expect(text(empty.host.querySelector('.stats-kinds__empty'))).toBe(EN.stats.byKind.empty);
  });

  it('writes a short activity time in seconds, never as "0 min"', async () => {
    vi.mocked(PracticeApi.getStats).mockResolvedValue({
      ...overview(),
      byKind: [
        { kind: 'chapter', activeMs: 3 * MINUTE, sessions: 2 },
        { kind: 'listening', activeMs: 5_000, sessions: 1 },
        { kind: 'review', activeMs: 0, sessions: 1 },
      ],
    });
    const { host } = await mountView();
    const figure = (kind: string): string =>
      text(host.querySelector(`[data-kind="${kind}"] .stats-kinds__figures strong`));
    expect(figure('chapter')).toBe('3 min');
    expect(figure('listening')).toBe('5 s');
    expect(figure('review')).toBe('0 s');
  });

  it('opens the view of each counted list', async () => {
    const { host, push } = await mountView();
    const counter = (key: string): HTMLButtonElement | null =>
      host.querySelector(`[data-count="${key}"]`);
    expect(text(counter('errors')?.querySelector('.stats-counts__value'))).toBe('23');
    expect(counter('errors')?.getAttribute('aria-label')).toBe(
      `${EN.common.sections.mistakes}: 23`,
    );
    expect(counter('inReview')?.getAttribute('aria-label')).toBe(`${EN.review.inReview}: 527`);
    expect(counter('dueNow')?.getAttribute('aria-label')).toBe(`${EN.review.dueNow}: 9`);

    const expected: Record<string, string> = {
      errors: '/practice/mistakes',
      sentenceErrors: '/practice/mistakes?tab=sentences',
      favorites: '/practice/favorites',
      mastered: '/practice/mastery?level=mastered',
      familiar: '/practice/mastery?level=familiar',
      inReview: '/practice',
      dueNow: '/practice',
    };
    for (const [key, url] of Object.entries(expected)) {
      counter(key)?.click();
      expect(push, key).toHaveBeenLastCalledWith(url);
    }
  });

  it('lists recent sessions and reopens an unfinished word session', async () => {
    const { host, push } = await mountView();
    const rows = [...host.querySelectorAll('.stats-session')];
    expect(rows).toHaveLength(5);
    expect(texts(host, '.stats-session__title')).toEqual([
      'IELTS vocabulary · Chapter 1',
      'Review',
      'The Hobbit, chapter 1',
      'Typing practice',
      'IELTS vocabulary · Chapter 1',
    ]);
    expect(text(rows[0]?.querySelector('.stats-session__meta'))).toContain('Recall spelling');
    expect(text(rows[0])).toContain('2 min');
    expect(text(rows[0])).toContain('75%');
    expect(text(rows[1])).toContain('40 s');
    expect(text(rows[1])).toContain('—');
    expect(text(rows[2]?.querySelector('.stats-session__meta'))).toContain('Intensive listening');
    expect(text(rows[3]?.querySelector('.stats-session__meta'))).not.toContain('Typing practice');

    // Every row has the action column (empty without a button), so the figures line up.
    expect(rows.map((row) => row.children.length)).toEqual([3, 3, 3, 3, 3]);
    expect(rows.every((row) => row.lastElementChild?.matches('.stats-session__action'))).toBe(true);
    // Only the unfinished chapter session can be continued; the ended one (#11) cannot.
    const resume = [...host.querySelectorAll<HTMLButtonElement>('.stats-session__resume')];
    expect(resume).toHaveLength(1);
    expect(rows[0]?.contains(resume[0] ?? null)).toBe(true);
    expect(text(resume[0])).toBe(EN.common.actions.continue);
    expect(resume[0]?.getAttribute('aria-label')).toBe('Continue “IELTS vocabulary · Chapter 1”');

    (rows[1] as HTMLElement).click();
    resume[0]?.click();
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/practice/session/words?session=7');
  });

  it('says when there are no sessions and retries a failed session list on its own', async () => {
    vi.mocked(PracticeApi.listSessions).mockResolvedValueOnce({ sessions: [] });
    const first = await mountView();
    expect(first.host.querySelector('.stats-recent')?.textContent).toContain(EN.stats.recent.empty);
    first.unmount();

    vi.mocked(PracticeApi.listSessions).mockRejectedValueOnce(
      new ApiError('', 500, 'internal_error'),
    );
    const { host } = await mountView();
    const failure = host.querySelector('.stats-recent .practice-async-state--error');
    expect(text(failure)).toContain(EN.apiErrors.internal_error);
    expect(tile(host, 'todayWords', 'value')).toBe('12');

    failure?.querySelector('button')?.click();
    await flushPromises();
    expect(host.querySelectorAll('.stats-session')).toHaveLength(5);
  });

  it.each(['zh-CN', 'de-DE', 'ja-JP'])('renders in %s without missing messages', async (locale) => {
    const { host } = await mountView(locale);
    expect(host.querySelector('.stats-tiles')).not.toBeNull();
    expect(frameworkWarnings()).toEqual([]);
  });
});
