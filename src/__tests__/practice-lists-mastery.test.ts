import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { ConfirmationOptions } from 'primevue/confirmationoptions';
import type { LearnerWordItem, MasteryLevel, MasteryList } from 'src/models/practice';
import PracticeMasteryView from 'src/pages/practice-page/views/PracticeMasteryView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { useVocabularyStore } from 'src/stores/vocabulary';
import { makeLearnerState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const confirmRequire = vi.hoisted(() => vi.fn<(options: ConfirmationOptions) => void>());
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: confirmRequire, close: vi.fn() }),
}));

// jsdom has no ResizeObserver; PrimeVue's tab list observes its size for the ink bar.
class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
vi.stubGlobal('ResizeObserver', NoopResizeObserver);

const api = vi.mocked(PracticeApi);

function entry(headword: string, entryId: number, overrides: Partial<LearnerWordItem> = {}) {
  return {
    wordKey: headword,
    headword,
    entryId,
    definition: `v. ${headword} 释义`,
    shortDefinition: { pos: 'v.', text: `${headword} 释义` },
    state: makeLearnerState({ wordKey: headword }),
    ...overrides,
  } satisfies LearnerWordItem;
}

const LONG_TERM = [
  entry('abandon', 2689, {
    masteredAt: '2026-11-02T10:00:00.000Z',
    state: makeLearnerState({ wordKey: 'abandon', isMastered: true }),
  }),
  entry('absolute', 4286, { masteredAt: '2026-10-30T10:00:00.000Z' }),
];
const SHORT_TERM = [
  entry('academic', 5159, { state: makeLearnerState({ wordKey: 'academic', streak: 3 }) }),
];

function listOf(items: LearnerWordItem[]): MasteryList {
  return {
    items,
    total: items.length,
    page: 1,
    pageSize: 50,
    counts: { mastered: 2, familiar: 5 },
  };
}

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

async function mountView(query: Record<string, string> = {}): Promise<MountedPractice> {
  const result = mountPractice(PracticeMasteryView, {
    route: { path: '/practice/mastery', query },
  });
  mounted.push(result);
  await flushPromises();
  return result;
}

async function click(element: Element | null | undefined): Promise<void> {
  expect(element, 'element to click').toBeTruthy();
  element?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await flushPromises();
}

const tabs = (host: HTMLElement): HTMLElement[] => [
  ...host.querySelectorAll<HTMLElement>('[role="tab"]'),
];

const counts = (host: HTMLElement): string[] =>
  [...host.querySelectorAll('.list-tabs__count')].map((badge) => badge.textContent ?? '');

const headwords = (host: HTMLElement): string[] =>
  [...host.querySelectorAll('.practice-word-row__headword')].map((word) => word.textContent ?? '');

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listMastery.mockImplementation((level: MasteryLevel) =>
    Promise.resolve(listOf(level === 'mastered' ? LONG_TERM : SHORT_TERM)),
  );
  api.setMastery.mockResolvedValue({ state: makeLearnerState({ wordKey: 'abandon' }) });
});

afterEach(async () => {
  mounted.splice(0).forEach((item) => item.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('PracticeMasteryView', () => {
  it('opens on the long-term words and shows the count of both tabs', async () => {
    const { host } = await mountView();

    expect(api.listMastery).toHaveBeenCalledOnce();
    expect(api.listMastery).toHaveBeenCalledWith('mastered', { page: 1, pageSize: 50 });
    expect(tabs(host).map((tab) => tab.textContent)).toEqual(['Long-term2', 'Short-term5']);
    expect(counts(host)).toEqual(['2', '5']);
    expect(headwords(host)).toEqual(['abandon', 'absolute']);
    expect(host.querySelector('.word-list-row__details')?.textContent).toBe(
      'Known since Nov 2, 2026',
    );
    expect(host.querySelector('[aria-label="Unmark “abandon” as known"]')).not.toBeNull();
  });

  it('loads the short-term words when their tab is opened', async () => {
    const { host } = await mountView();

    await click(tabs(host)[1]);

    expect(api.listMastery).toHaveBeenLastCalledWith('familiar', { page: 1, pageSize: 50 });
    expect(headwords(host)).toEqual(['academic']);
    expect(host.querySelector('.word-list-row__details')?.textContent).toBe(
      'Right 3 times in a row',
    );
    expect(host.querySelector('[aria-label^="Unmark"]')).toBeNull();
  });

  it('un-marks a long-term word after the confirmation', async () => {
    const vocabulary = useVocabularyStore();
    vocabulary.setMastered(2689, true);
    const { host } = await mountView();

    await click(host.querySelector('[aria-label="Unmark “abandon” as known"]'));
    const request = confirmRequire.mock.calls[0]?.[0];
    expect(request?.group).toBe('practice');
    expect(request?.message).toContain('abandon');
    expect(api.setMastery).not.toHaveBeenCalled();

    request?.accept?.();
    await flushPromises();

    expect(api.setMastery).toHaveBeenCalledWith({ wordKey: 'abandon', mastered: false });
    expect(headwords(host)).toEqual(['absolute']);
    expect(counts(host)).toEqual(['1', '5']);
    expect(host.querySelector('.list-feedback')?.textContent).toContain(
      '“abandon” is no longer marked as known.',
    );
    // The reader's copy of the known words follows at once.
    expect(vocabulary.isMastered(2689)).toBe(false);
  });

  it('still says which word was un-marked when the list becomes empty', async () => {
    api.listMastery.mockImplementation((level: MasteryLevel) =>
      Promise.resolve({
        ...listOf(level === 'mastered' ? [LONG_TERM[0]!] : SHORT_TERM),
        counts: { mastered: 1, familiar: 5 },
      }),
    );
    const { host } = await mountView();

    await click(host.querySelector('[aria-label="Unmark “abandon” as known"]'));
    confirmRequire.mock.calls[0]?.[0].accept?.();
    await flushPromises();

    expect(host.textContent).toContain('No long-term words yet');
    expect(host.querySelector('.list-feedback')?.textContent).toContain(
      '“abandon” is no longer marked as known.',
    );
    expect(counts(host)).toEqual(['0', '5']);
  });

  it('mirrors an un-mark in the reader without sending it a second time', async () => {
    localStorage.setItem('happyenglish-vocabulary-mastery-uploaded-v1', 'true');
    api.getMasteredEntryIds.mockResolvedValue({ entryIds: [2689] });
    const vocabulary = useVocabularyStore();
    await vocabulary.hydrate();
    expect(vocabulary.isMastered(2689)).toBe(true);
    const { host } = await mountView();

    await click(host.querySelector('[aria-label="Unmark “abandon” as known"]'));
    confirmRequire.mock.calls[0]?.[0].accept?.();
    await flushPromises();

    expect(vocabulary.isMastered(2689)).toBe(false);
    expect(vocabulary.isMasteryPending(2689)).toBe(false);
    expect(api.setMastery).toHaveBeenCalledOnce();
    expect(api.setMastery).toHaveBeenCalledWith({ wordKey: 'abandon', mastered: false });
  });

  it('keeps the word and shows why when un-marking fails', async () => {
    api.setMastery.mockRejectedValueOnce(new ApiError('', 404, 'word_not_found'));
    const { host } = await mountView();

    await click(host.querySelector('[aria-label="Unmark “abandon” as known"]'));
    confirmRequire.mock.calls[0]?.[0].accept?.();
    await flushPromises();

    expect(headwords(host)).toEqual(['abandon', 'absolute']);
    expect(host.querySelector('.list-feedback [role="alert"]')).not.toBeNull();
  });

  it('searches inside the open tab', async () => {
    const { host } = await mountView();
    const input = host.querySelector<HTMLInputElement>('input[type="search"]');
    if (input) input.value = 'ab';
    input?.dispatchEvent(new Event('input', { bubbles: true }));
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flushPromises();

    expect(api.listMastery).toHaveBeenLastCalledWith('mastered', {
      q: 'ab',
      page: 1,
      pageSize: 50,
    });
  });

  it('explains empty tabs', async () => {
    api.listMastery.mockResolvedValue({ ...listOf([]), counts: { mastered: 0, familiar: 0 } });
    const { host } = await mountView();
    expect(host.textContent).toContain('No long-term words yet');

    await click(tabs(host)[1]);
    expect(host.textContent).toContain('No short-term words yet');
  });

  it('shows a failed load as an error with retry', async () => {
    api.listMastery.mockRejectedValueOnce(new ApiError('', 500, 'internal_error'));
    const { host } = await mountView();

    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(host.textContent).not.toContain('No long-term words yet');
    const retry = [...host.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Retry'),
    );
    await click(retry);
    expect(headwords(host)).toEqual(['abandon', 'absolute']);
  });

  it('links to the vocabulary size test', async () => {
    const { host, push } = await mountView();
    const link = [...host.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Take the vocabulary size test'),
    );
    await click(link);
    expect(push).toHaveBeenCalledWith('/practice/vocab-test');
  });
});

describe('PracticeMasteryView — level in the query', () => {
  const selected = (host: HTMLElement): string[] =>
    tabs(host)
      .filter((tab) => tab.getAttribute('aria-selected') === 'true')
      .map((tab) => tab.textContent ?? '');

  it('opens the short-term tab from ?level=familiar', async () => {
    const { host } = await mountView({ level: 'familiar' });

    expect(api.listMastery).toHaveBeenCalledOnce();
    expect(api.listMastery).toHaveBeenCalledWith('familiar', { page: 1, pageSize: 50 });
    expect(selected(host)).toEqual(['Short-term5']);
    expect(headwords(host)).toEqual(['academic']);
  });

  it('falls back to the long-term tab for any other level', async () => {
    const { host } = await mountView({ level: 'known' });
    expect(api.listMastery).toHaveBeenCalledWith('mastered', { page: 1, pageSize: 50 });
    expect(selected(host)).toEqual(['Long-term2']);
  });

  it('replaces the query when the tab changes, without a new history entry', async () => {
    const { host, router, push } = await mountView({ level: 'mastered' });
    const replace = vi.spyOn(router, 'replace');

    await click(tabs(host)[1]);
    expect(replace).toHaveBeenCalledOnce();
    expect(router.currentRoute.value.path).toBe('/practice/mastery');
    expect(router.currentRoute.value.query).toEqual({ level: 'familiar' });

    await click(tabs(host)[0]);
    expect(router.currentRoute.value.query).toEqual({ level: 'mastered' });
    expect(replace).toHaveBeenCalledTimes(2);
    expect(push).not.toHaveBeenCalled();
  });

  it('follows a link that changes only the level, and ignores other pages', async () => {
    const { host, router } = await mountView();

    await router.push('/practice/mastery?level=familiar');
    await flushPromises();
    expect(selected(host)).toEqual(['Short-term5']);
    expect(api.listMastery).toHaveBeenLastCalledWith('familiar', { page: 1, pageSize: 50 });

    const calls = api.listMastery.mock.calls.length;
    await router.push('/practice/stats');
    await flushPromises();
    expect(selected(host)).toEqual(['Short-term5']);
    expect(api.listMastery).toHaveBeenCalledTimes(calls);
  });
});
