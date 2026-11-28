import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { nextTick } from 'vue';
import PracticeReviewCard from 'src/components/practice/PracticeReviewCard.vue';
import messages from 'src/i18n';
import type { ReviewSummary } from 'src/models/practice';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { toLocalDate } from 'src/utils/practice-dates';
import { makeSession, makeWordSessionState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const EN = messages['en-US'].practice;

let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

function summary(overrides: Partial<ReviewSummary> = {}): ReviewSummary {
  return { inReview: 50, dueNow: 12, reviewedToday: 20, remainingToday: 80, ...overrides };
}

// A block body: a function returned from beforeEach would be run as the test's teardown.
beforeEach(() => {
  // Dates in the texts depend on today (the year is added to dates of other years).
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 28, 12, 0, 0));
  vi.mocked(PracticeApi.getReviewSummary).mockReset();
  vi.mocked(PracticeApi.startSession).mockReset();
  vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue(summary());
  warn = vi.spyOn(console, 'warn');
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  warn.mockRestore();
  vi.useRealTimers();
});

async function mountCard(locale?: string): Promise<MountedPractice> {
  mounted = mountPractice(PracticeReviewCard, locale ? { locale } : {});
  await flushPromises();
  return mounted;
}

const startButton = (host: HTMLElement): HTMLButtonElement | null =>
  host.querySelector('.practice-review-card__action button');
const statusText = (host: HTMLElement): string =>
  host.querySelector('.practice-review-card__status')?.textContent?.trim() ?? '';
const figureValues = (host: HTMLElement): string[] =>
  [...host.querySelectorAll('.practice-review-card__figure-value')].map(
    (node) => node.textContent?.trim() ?? '',
  );

/** Messages vue-i18n or Vue printed while the card was on screen. */
function frameworkWarnings(): string[] {
  return warn.mock.calls
    .map((call) => String(call[0]))
    .filter((text) => text.includes('[intlify]') || text.includes('[Vue warn]'));
}

describe('PracticeReviewCard', () => {
  it('shows the loading state until the summary arrives', () => {
    vi.mocked(PracticeApi.getReviewSummary).mockReturnValue(new Promise(() => undefined));
    mounted = mountPractice(PracticeReviewCard);
    expect(mounted.host.querySelector('.practice-async-state--loading')).not.toBeNull();
    expect(startButton(mounted.host)).toBeNull();
  });

  it('asks for the summary with the daily limit of the preferences and reloads when it changes', async () => {
    usePracticePreferencesStore().update('review', { dailyLimit: 60 });
    await mountCard();
    expect(PracticeApi.getReviewSummary).toHaveBeenCalledWith({ dailyLimit: 60 });

    usePracticePreferencesStore().update('review', { dailyLimit: 80 });
    await nextTick();
    await flushPromises();
    expect(PracticeApi.getReviewSummary).toHaveBeenLastCalledWith({ dailyLimit: 80 });
    expect(mounted?.host.textContent).toContain('Daily limit: 80');
  });

  it('offers due words with the session size on the button', async () => {
    const { host } = await mountCard();
    expect(figureValues(host)).toEqual(['12', '80', '50']);
    const button = startButton(host);
    expect(button?.disabled).toBe(false);
    expect(button?.textContent).toContain('Start review (12)');
    expect(host.querySelector('.practice-review-card__status')).toBeNull();
    expect(frameworkWarnings()).toEqual([]);
  });

  it('starts a review of the due words that today’s limit allows, then opens it', async () => {
    vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue(
      summary({ dueNow: 30, remainingToday: 10 }),
    );
    vi.mocked(PracticeApi.startSession).mockResolvedValue(
      makeWordSessionState(2, { session: makeSession({ id: 31, kind: 'review' }) }),
    );
    const { host, push } = await mountCard();

    startButton(host)?.click();
    await flushPromises();

    expect(PracticeApi.startSession).toHaveBeenCalledWith({
      kind: 'review',
      limit: 10,
      mode: 'dictation',
      localDate: toLocalDate(),
      shuffle: false,
      dailyLimit: 100,
    });
    expect(push).toHaveBeenCalledWith('/practice/session/words?session=31');
  });

  it('never starts a review as walkman and caps the size at one session’s maximum', async () => {
    usePracticePreferencesStore().setLastWordMode('walkman');
    vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue(
      summary({ dueNow: 320, remainingToday: 400, inReview: 900 }),
    );
    vi.mocked(PracticeApi.startSession).mockResolvedValue(makeWordSessionState(1));
    const { host } = await mountCard();
    expect(startButton(host)?.textContent).toContain('Start review (200)');

    startButton(host)?.click();
    await flushPromises();
    expect(PracticeApi.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'review', limit: 200, mode: 'dictation' }),
    );
  });

  it('is disabled with the next review date when nothing is due', async () => {
    vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue(
      summary({
        dueNow: 0,
        inReview: 5,
        reviewedToday: 0,
        remainingToday: 100,
        nextDueDate: '2026-12-02',
      }),
    );
    const { host } = await mountCard();
    const button = startButton(host);
    expect(button?.disabled).toBe(true);
    expect(button?.textContent).toContain('Start review');
    expect(button?.textContent).not.toContain('(');
    expect(statusText(host)).toBe('Nothing is due right now. Next review: Wed, Dec 2.');
    const status = host.querySelector('.practice-review-card__status');
    expect(status?.classList).toContain('practice-review-card__status--nothingDue');
    expect(button?.getAttribute('aria-describedby')).toBe(status?.id);

    button?.click();
    await flushPromises();
    expect(PracticeApi.startSession).not.toHaveBeenCalled();
  });

  it('adds the year to the next review date only when it is not this year', async () => {
    vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue(
      summary({ dueNow: 0, inReview: 5, remainingToday: 100, nextDueDate: '2027-02-27' }),
    );
    const later = await mountCard();
    expect(statusText(later.host)).toBe(
      'Nothing is due right now. Next review: Sat, Feb 27, 2027.',
    );
    later.unmount();

    vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue(
      summary({ dueNow: 0, inReview: 5, remainingToday: 100, nextDueDate: '2026-12-31' }),
    );
    const { host } = await mountCard('zh-CN');
    expect(statusText(host)).toContain('12月31日周四');
    expect(statusText(host)).not.toContain('2026');
  });

  it('explains that nothing is scheduled yet when no word is in review', async () => {
    vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue(
      summary({ dueNow: 0, inReview: 0, reviewedToday: 0, remainingToday: 100 }),
    );
    const { host } = await mountCard();
    expect(startButton(host)?.disabled).toBe(true);
    expect(statusText(host)).toBe(EN.review.noneInReview);
  });

  it('is disabled with today’s count when the daily limit is reached', async () => {
    vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue(
      summary({ dueNow: 9, inReview: 60, reviewedToday: 100, remainingToday: 0 }),
    );
    const { host } = await mountCard();
    expect(startButton(host)?.disabled).toBe(true);
    expect(statusText(host)).toBe('Daily limit reached: 100 words reviewed today.');
    expect(host.querySelector('.practice-review-card__status--limitReached')).not.toBeNull();
  });

  it('shows a refused start inline and reloads the out-of-date summary', async () => {
    vi.mocked(PracticeApi.startSession).mockRejectedValue(
      new ApiError('limit', 409, 'review_limit_reached'),
    );
    const { host, push } = await mountCard();
    vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue(
      summary({ dueNow: 12, reviewedToday: 100, remainingToday: 0 }),
    );

    startButton(host)?.click();
    await flushPromises();

    const alert = host.querySelector('.practice-review-card__error');
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.textContent?.trim()).toBe(EN.apiErrors.review_limit_reached);
    expect(PracticeApi.getReviewSummary).toHaveBeenCalledTimes(2);
    expect(startButton(host)?.disabled).toBe(true);
    expect(push).not.toHaveBeenCalled();
  });

  it('keeps the summary when the start fails for another reason', async () => {
    vi.mocked(PracticeApi.startSession).mockRejectedValue(new ApiError('', 0, 'network'));
    const { host } = await mountCard();

    startButton(host)?.click();
    await flushPromises();

    expect(host.querySelector('.practice-review-card__error')?.textContent?.trim()).toBe(
      EN.apiErrors.network,
    );
    expect(PracticeApi.getReviewSummary).toHaveBeenCalledTimes(1);
    expect(startButton(host)?.disabled).toBe(false);
  });

  it('shows a failed load with a retry that loads again', async () => {
    vi.mocked(PracticeApi.getReviewSummary).mockRejectedValueOnce(
      new ApiError('', 500, 'internal_error'),
    );
    const { host } = await mountCard();
    const failure = host.querySelector('.practice-async-state--error');
    expect(failure?.textContent).toContain(EN.apiErrors.internal_error);
    expect(startButton(host)).toBeNull();

    failure?.querySelector('button')?.click();
    await flushPromises();
    expect(PracticeApi.getReviewSummary).toHaveBeenCalledTimes(2);
    expect(figureValues(host)).toEqual(['12', '80', '50']);
  });

  it('is translated in Chinese without missing messages', async () => {
    const { host } = await mountCard('zh-CN');
    expect(startButton(host)?.textContent).toContain('开始复习（12）');
    expect(host.textContent).toContain('每日上限：100');
    expect(frameworkWarnings()).toEqual([]);
  });
});
