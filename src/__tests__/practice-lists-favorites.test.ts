import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { ConfirmationOptions } from 'primevue/confirmationoptions';
import type { LearnerWordItem, PagedResult } from 'src/models/practice';
import PracticeFavoritesView from 'src/pages/practice-page/views/PracticeFavoritesView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { toLocalDate } from 'src/utils/practice-dates';
import { makeLearnerState, makeSession, makeWordSessionState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const confirmRequire = vi.hoisted(() => vi.fn<(options: ConfirmationOptions) => void>());
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: confirmRequire, close: vi.fn() }),
}));

const api = vi.mocked(PracticeApi);

function saved(headword: string, favoritedAt = '2026-11-20T09:30:00.000Z'): LearnerWordItem {
  const wordKey = headword.toLowerCase();
  return {
    wordKey,
    headword,
    phoneticUs: `/${wordKey}/`,
    definition: `adj. ${wordKey} 释义`,
    shortDefinition: { pos: 'adj.', text: `${wordKey} 释义` },
    state: makeLearnerState({ wordKey, isFavorite: true }),
    favoritedAt,
  };
}

const page = (items: LearnerWordItem[], total = items.length): PagedResult<LearnerWordItem> => ({
  items,
  total,
  page: 1,
  pageSize: 50,
});

const SAMPLE = [saved('Gentle'), saved('Window'), saved('Borrow')];

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

async function mountView(): Promise<MountedPractice> {
  const result = mountPractice(PracticeFavoritesView, { route: { path: '/practice/favorites' } });
  mounted.push(result);
  await flushPromises();
  return result;
}

async function click(element: Element | null | undefined): Promise<void> {
  expect(element, 'element to click').toBeTruthy();
  element?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await flushPromises();
}

const buttonByText = (host: HTMLElement, text: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
    button.textContent?.includes(text),
  );

const headwords = (host: HTMLElement): string[] =>
  [...host.querySelectorAll('.practice-word-row__headword')].map((word) => word.textContent ?? '');

async function check(host: HTMLElement, headword: string): Promise<void> {
  const row = [...host.querySelectorAll<HTMLElement>('.word-list-row')].find(
    (candidate) =>
      candidate.querySelector('.practice-word-row__headword')?.textContent === headword,
  );
  await click(row?.querySelector('input[type="checkbox"]'));
}

function typeSearch(host: HTMLElement, text: string): void {
  const input = host.querySelector<HTMLInputElement>('input[type="search"]');
  expect(input).toBeTruthy();
  if (!input) return;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listFavorites.mockResolvedValue(page(SAMPLE));
  api.setFavorite.mockResolvedValue({ state: makeLearnerState() });
  api.startSession.mockResolvedValue(
    makeWordSessionState(2, { session: makeSession({ id: 9, kind: 'favorites' }) }),
  );
});

afterEach(async () => {
  vi.useRealTimers();
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('PracticeFavoritesView', () => {
  it('lists the saved words with a play button and the date they were saved', async () => {
    const { host } = await mountView();

    expect(api.listFavorites).toHaveBeenCalledWith({ page: 1, pageSize: 50 });
    expect(headwords(host)).toEqual(['Gentle', 'Window', 'Borrow']);
    const first = host.querySelector('.word-list-row');
    expect(first?.querySelector('.practice-word-row__meaning')?.textContent).toBe(
      'adj. gentle 释义',
    );
    // The reader's accent is British; a word with only an American IPA still shows it.
    expect(first?.querySelector('.practice-word-row__phonetic')?.textContent).toBe('/gentle/');
    expect(first?.querySelector('[aria-label="Play audio"]')).not.toBeNull();
    expect(first?.querySelector('.word-list-row__details')?.textContent).toContain(
      'Saved on Nov 20, 2026',
    );
    expect(host.querySelector('.word-list-group__heading')).toBeNull();
  });

  it('searches 300 ms after typing stops', async () => {
    vi.useFakeTimers();
    const { host } = await mountView();

    typeSearch(host, 'win');
    vi.advanceTimersByTime(299);
    expect(api.listFavorites).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await flushPromises();

    expect(api.listFavorites).toHaveBeenLastCalledWith({ q: 'win', page: 1, pageSize: 50 });
  });

  it('explains when nothing matches and clears the search', async () => {
    const { host } = await mountView();
    api.listFavorites.mockResolvedValue(page([]));

    typeSearch(host, 'zzz');
    host
      .querySelector('input[type="search"]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flushPromises();
    expect(host.textContent).toContain('No matching results');

    api.listFavorites.mockResolvedValue(page(SAMPLE));
    await click(buttonByText(host, 'Clear search'));
    expect(api.listFavorites).toHaveBeenLastCalledWith({ page: 1, pageSize: 50 });
    expect(host.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe('');
  });

  it('explains an empty list of saved words', async () => {
    api.listFavorites.mockResolvedValue(page([]));
    const { host } = await mountView();
    expect(host.textContent).toContain('No saved words yet');
  });

  it('shows a failed load as an error with retry', async () => {
    api.listFavorites.mockRejectedValueOnce(new ApiError('', 0, 'network'));
    const { host } = await mountView();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Cannot reach the server');
    expect(host.textContent).not.toContain('No saved words yet');
    await click(buttonByText(host, 'Retry'));
    expect(headwords(host)).toHaveLength(3);
  });

  it('practices the saved words, or only the selected ones', async () => {
    const { host, push } = await mountView();

    await click(buttonByText(host, 'Practice all saved words'));
    expect(api.startSession).toHaveBeenLastCalledWith({
      kind: 'favorites',
      mode: 'dictation',
      localDate: toLocalDate(),
      shuffle: false,
      dailyLimit: 100,
    });
    expect(push).toHaveBeenLastCalledWith('/practice/session/words?session=9');

    await check(host, 'Window');
    await click(buttonByText(host, 'Practice selected (1)'));
    expect(api.startSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'favorites', wordKeys: ['window'] }),
    );
  });

  it('unsaves the selected words after the confirmation', async () => {
    const { host } = await mountView();
    await check(host, 'Gentle');
    await check(host, 'Borrow');

    await click(buttonByText(host, 'Remove (2)'));
    const request = confirmRequire.mock.calls[0]?.[0];
    expect(request?.header).toBe('Remove from saved words');
    request?.accept?.();
    await flushPromises();

    expect(api.setFavorite.mock.calls.map(([input]) => input)).toEqual([
      { wordKey: 'gentle', favorite: false },
      { wordKey: 'borrow', favorite: false },
    ]);
    expect(headwords(host)).toEqual(['Window']);
    expect(host.querySelector('.list-feedback')?.textContent).toContain(
      'Removed from saved words: 2.',
    );
  });

  it('keeps the words that could not be unsaved and says why', async () => {
    api.setFavorite
      .mockResolvedValueOnce({ state: makeLearnerState() })
      .mockRejectedValueOnce(new ApiError('', 500, 'internal_error'));
    const { host } = await mountView();
    await check(host, 'Gentle');
    await check(host, 'Window');

    await click(buttonByText(host, 'Remove (2)'));
    confirmRequire.mock.calls[0]?.[0].accept?.();
    await flushPromises();

    expect(headwords(host)).toEqual(['Window', 'Borrow']);
    expect(host.querySelector('.list-feedback [role="alert"]')).not.toBeNull();
    expect(host.querySelector('.word-list-row--selected')?.textContent).toContain('Window');
  });

  it('turns 5 to 20 selected words into an AI story', async () => {
    api.listFavorites.mockResolvedValue(page([...SAMPLE, saved('Candle'), saved('Meadow')]));
    const { host, router } = await mountView();
    expect(buttonByText(host, 'AI story')?.disabled).toBe(true);

    await check(host, 'Window');
    // One word is too few for a story (the story view needs at least 5).
    expect(buttonByText(host, 'AI story')?.disabled).toBe(true);
    await click(host.querySelector('.word-selection-bar input'));
    await click(buttonByText(host, 'AI story'));

    expect(router.currentRoute.value.path).toBe('/practice/stories');
    expect(router.currentRoute.value.query).toEqual({
      words: 'gentle,window,borrow,candle,meadow',
    });
  });
});
