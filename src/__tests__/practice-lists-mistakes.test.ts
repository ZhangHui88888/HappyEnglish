import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { ConfirmationOptions } from 'primevue/confirmationoptions';
import type { LearnerWordItem, PagedResult } from 'src/models/practice';
import PracticeMistakesView from 'src/pages/practice-page/views/PracticeMistakesView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { addDays, toLocalDate } from 'src/utils/practice-dates';
import { makeLearnerState, makeSession, makeWordSessionState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const confirmRequire = vi.hoisted(() => vi.fn<(options: ConfirmationOptions) => void>());
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: confirmRequire, close: vi.fn() }),
}));

vi.mock('src/components/practice/PracticeChapterPicker.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'ChapterPickerStub',
      emits: ['update:bookId', 'update:chapters'],
      setup:
        (_props, { emit }) =>
        () =>
          h('div', { class: 'chapter-picker-stub' }, [
            h('button', { class: 'pick-book', onClick: () => emit('update:bookId', 7) }, 'book'),
            h(
              'button',
              {
                class: 'pick-chapter',
                onClick: () => emit('update:chapters', [{ id: 71, position: 2 }]),
              },
              'chapter',
            ),
          ]),
    }),
  };
});

// Loaded with defineAsyncComponent, which only unwraps `default` of a real ES module.
vi.mock('src/pages/practice-page/listening/SentenceMistakesPanel.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    __esModule: true,
    default: defineComponent({
      name: 'SentenceMistakesStub',
      setup: () => () => h('div', { class: 'sentence-mistakes-stub' }),
    }),
  };
});

// jsdom has no ResizeObserver; PrimeVue's tab list observes its size for the ink bar.
class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
vi.stubGlobal('ResizeObserver', NoopResizeObserver);

const api = vi.mocked(PracticeApi);
const TODAY = toLocalDate();

function mistake(headword: string, overrides: Partial<LearnerWordItem> = {}): LearnerWordItem {
  const wordKey = headword.toLowerCase();
  return {
    wordKey,
    headword,
    entryId: 1,
    phoneticUk: `/${wordKey}-uk/`,
    phoneticUs: `/${wordKey}-us/`,
    definition: `n. ${wordKey} 释义`,
    shortDefinition: { pos: 'n.', text: `${wordKey} 释义` },
    state: makeLearnerState({ wordKey, inErrorBook: true, wrongCount: 1 }),
    lastWrongDate: TODAY,
    ...overrides,
  };
}

const page = (items: LearnerWordItem[], total = items.length): PagedResult<LearnerWordItem> => ({
  items,
  total,
  page: 1,
  pageSize: 50,
});

const SAMPLE = [
  mistake('Apple', {
    lastWrongInput: 'aple',
    lastWrongMode: 'dictation',
    lastWrongBook: { id: 1, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' },
    lastWrongChapter: { id: 12, position: 2 },
    state: makeLearnerState({ wordKey: 'apple', inErrorBook: true, wrongCount: 3 }),
  }),
  mistake('River', { lastWrongMode: 'listen_choice' }),
  mistake('Bright', { lastWrongDate: addDays(TODAY, -1) }),
  mistake('Quiet', { lastWrongDate: '2026-11-20' }),
];

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

async function mountView(query: Record<string, string> = {}): Promise<MountedPractice> {
  const result = mountPractice(PracticeMistakesView, {
    route: { path: '/practice/mistakes', query },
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

const buttonByText = (host: HTMLElement, text: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
    button.textContent?.includes(text),
  );

const rowOf = (host: HTMLElement, headword: string): HTMLElement | undefined =>
  [...host.querySelectorAll<HTMLElement>('.word-list-row')].find(
    (row) => row.querySelector('.practice-word-row__headword')?.textContent === headword,
  );

async function check(host: HTMLElement, headword: string): Promise<void> {
  await click(rowOf(host, headword)?.querySelector('input[type="checkbox"]'));
}

const lastQuery = () => api.listErrorWords.mock.calls.at(-1)?.[0];

async function pickOption(host: HTMLElement, selectIndex: number, label: string): Promise<void> {
  await click(host.querySelectorAll('.mistake-filter-fields .p-select')[selectIndex]);
  const option = [...document.body.querySelectorAll<HTMLElement>('.p-select-option')].find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  expect(option, `option ${label}`).toBeTruthy();
  // PrimeVue's select picks an option on mousedown.
  option?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  await flushPromises();
}

async function typeDate(host: HTMLElement, index: number, value: string): Promise<void> {
  const input = host.querySelectorAll<HTMLInputElement>('input[type="date"]')[index];
  expect(input).toBeTruthy();
  if (!input) return;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await flushPromises();
}

async function search(host: HTMLElement, text: string): Promise<void> {
  const input = host.querySelector<HTMLInputElement>('input[type="search"]');
  expect(input).toBeTruthy();
  if (!input) return;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await flushPromises();
}

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listErrorWords.mockResolvedValue(page(SAMPLE));
  api.startSession.mockResolvedValue(
    makeWordSessionState(2, { session: makeSession({ id: 42, kind: 'errors' }) }),
  );
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('PracticeMistakesView — words', () => {
  it('shows the loading state, then the mistakes grouped by the day of the last mistake', async () => {
    let release: (result: PagedResult<LearnerWordItem>) => void = () => undefined;
    api.listErrorWords.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const result = mountPractice(PracticeMistakesView, { route: { path: '/practice/mistakes' } });
    mounted.push(result);
    const { host } = result;
    expect(host.querySelector('.practice-async-state--loading')).not.toBeNull();

    release(page(SAMPLE));
    await flushPromises();

    expect(api.listErrorWords).toHaveBeenCalledWith({ page: 1, pageSize: 50 });
    const headings = [...host.querySelectorAll('.word-list-group__heading')].map((heading) =>
      heading.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(headings[0]).toBe('Today 2 words');
    expect(headings[1]).toBe('Yesterday 1 word');
    expect(headings[2]).toContain('Nov 20, 2026');

    const apple = rowOf(host, 'Apple');
    expect(apple?.querySelector('.practice-word-row__phonetic')?.textContent).toBe('/apple-uk/');
    expect(apple?.querySelector('.practice-word-row__meaning')?.textContent).toBe('n. apple 释义');
    expect(apple?.querySelector('s')?.textContent).toBe('aple');
    const details = apple?.querySelector('.word-list-row__details')?.textContent ?? '';
    expect(details).toContain('Your answer');
    expect(details).toContain('Mistakes: 3');
    expect(details).toContain('Dictation');
    expect(details).toContain('IELTS vocabulary · Chapter 2');
    expect(rowOf(host, 'River')?.querySelector('s')).toBeNull();
    expect(rowOf(host, 'River')?.textContent).toContain('Listen and choose');
    expect(apple?.querySelector('[aria-label="Play audio"]')).not.toBeNull();
    expect(host.querySelector('.word-list-more')?.textContent).toContain('Showing 4 of 4');
    expect(buttonByText(host, 'Load more')).toBeUndefined();
  });

  it('loads the next page with "load more"', async () => {
    const first = Array.from({ length: 50 }, (_unused, index) => mistake(`word${index}`));
    api.listErrorWords
      .mockResolvedValueOnce(page(first, 51))
      .mockResolvedValueOnce(page([mistake('Last')], 51));
    const { host } = await mountView();

    await click(buttonByText(host, 'Load more'));

    expect(api.listErrorWords).toHaveBeenLastCalledWith({ page: 2, pageSize: 50 });
    expect(host.querySelectorAll('.word-list-row')).toHaveLength(51);
    expect(host.querySelector('.word-list-more')?.textContent).toContain('Showing 51 of 51');
  });

  it('shows a failed load as an error with retry, never as an empty book', async () => {
    api.listErrorWords.mockRejectedValueOnce(new ApiError('boom', 500, 'internal_error'));
    const { host } = await mountView();

    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).not.toContain('practice.apiErrors');
    expect(alert?.textContent?.trim()).not.toBe('');
    expect(host.textContent).not.toContain('No mistakes yet');

    await click(buttonByText(host, 'Retry'));
    expect(api.listErrorWords).toHaveBeenCalledTimes(2);
    expect(rowOf(host, 'Apple')).toBeDefined();
  });

  it('explains an empty mistake book and links to the word books', async () => {
    api.listErrorWords.mockResolvedValue(page([]));
    const { host, push } = await mountView();

    expect(host.textContent).toContain('No mistakes yet');
    await click(buttonByText(host, 'Choose a word book'));
    expect(push).toHaveBeenCalledWith('/practice/books');
  });

  it('sends every filter with the list request', async () => {
    const { host } = await mountView();

    await search(host, ' ab ');
    expect(lastQuery()).toEqual({ q: 'ab', page: 1, pageSize: 50 });

    await click(buttonByText(host, 'Filters'));
    const labels = () =>
      [...host.querySelectorAll('.mistake-filter-fields .p-select-label')].map((label) =>
        label.textContent?.trim(),
      );
    expect(labels()).toEqual(['Any mode', 'No minimum']);
    await pickOption(host, 0, 'Recall spelling');
    await pickOption(host, 1, '3 times or more');
    await typeDate(host, 0, '2026-11-01');
    await typeDate(host, 1, '2026-11-27');
    await click(host.querySelector('.pick-book'));
    await click(host.querySelector('.pick-chapter'));

    expect(lastQuery()).toEqual({
      q: 'ab',
      bookId: 7,
      chapterId: 71,
      mode: 'recall',
      minWrong: 3,
      from: '2026-11-01',
      to: '2026-11-27',
      page: 1,
      pageSize: 50,
    });
    expect(buttonByText(host, 'Filters (5)')).toBeDefined();

    await click(buttonByText(host, 'Clear filters'));
    expect(lastQuery()).toEqual({ page: 1, pageSize: 50 });
    expect(host.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe('');
  });

  it('offers to clear the filters when nothing matches', async () => {
    const { host } = await mountView();
    api.listErrorWords.mockResolvedValue(page([]));

    await search(host, 'zzz');
    expect(host.textContent).toContain('No matching results');
    expect(host.textContent).not.toContain('No mistakes yet');

    api.listErrorWords.mockResolvedValue(page(SAMPLE));
    const clear = [...host.querySelectorAll<HTMLButtonElement>('.word-list-empty button')];
    await click(clear[0]);
    expect(lastQuery()).toEqual({ page: 1, pageSize: 50 });
  });

  it('practices every matching word when nothing is selected', async () => {
    const { host, push } = await mountView();
    await search(host, 'ab');

    await click(buttonByText(host, 'Practice all matching (4)'));

    expect(api.startSession).toHaveBeenCalledWith({
      kind: 'errors',
      errorFilter: { q: 'ab' },
      mode: 'dictation',
      localDate: TODAY,
      shuffle: false,
      dailyLimit: 100,
    });
    expect(push).toHaveBeenCalledWith('/practice/session/words?session=42');
  });

  it('practices the selected words and selects all with one box', async () => {
    const { host, push } = await mountView();

    await check(host, 'River');
    await check(host, 'Apple');
    expect(host.querySelector('.word-selection-bar__status')?.textContent).toBe('Selected: 2');
    await click(buttonByText(host, 'Practice selected (2)'));

    expect(api.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'errors', wordKeys: ['apple', 'river'] }),
    );
    expect(api.startSession.mock.calls[0]?.[0]).not.toHaveProperty('errorFilter');
    expect(push).toHaveBeenCalledWith('/practice/session/words?session=42');

    const selectAll = host.querySelector<HTMLInputElement>('.word-selection-bar input');
    await click(selectAll);
    expect(host.querySelectorAll('.word-list-row--selected')).toHaveLength(4);
    await click(selectAll);
    expect(host.querySelectorAll('.word-list-row--selected')).toHaveLength(0);
  });

  it('shows a failed start inline and stays on the page', async () => {
    api.startSession.mockRejectedValueOnce(new ApiError('', 409, 'no_words_available'));
    const { host, push } = await mountView();

    await click(buttonByText(host, 'Practice all matching'));

    expect(host.querySelector('.list-feedback [role="alert"]')?.textContent).toContain(
      'There are no words to practice here right now.',
    );
    expect(push).not.toHaveBeenCalled();
  });

  it('removes the selected words only after the confirmation', async () => {
    api.removeErrorWords.mockResolvedValue({ removed: 1 });
    const { host } = await mountView();

    await check(host, 'Apple');
    await click(buttonByText(host, 'Remove (1)'));

    expect(confirmRequire).toHaveBeenCalledOnce();
    const request = confirmRequire.mock.calls[0]?.[0];
    expect(request?.group).toBe('practice');
    expect(request?.message).toContain('(1)');
    expect(api.removeErrorWords).not.toHaveBeenCalled();

    request?.accept?.();
    await flushPromises();

    expect(api.removeErrorWords).toHaveBeenCalledWith(['apple']);
    expect(rowOf(host, 'Apple')).toBeUndefined();
    expect(host.querySelector('.list-feedback')?.textContent).toContain(
      'Removed from the mistake book: 1.',
    );
    expect(host.querySelector('.word-list-more')?.textContent).toContain('Showing 3 of 3');
    expect(api.listErrorWords).toHaveBeenCalledOnce();
  });

  it('opens an AI story with 5 to 20 selected words and explains the range', async () => {
    const many = Array.from({ length: 21 }, (_unused, index) => mistake(`word${index}`));
    api.listErrorWords.mockResolvedValue(page([...SAMPLE, ...many]));
    const { host, router } = await mountView();
    expect(host.querySelector('.word-selection-bar__status')?.textContent).toContain(
      'or 5 to 20 of them to write an AI story',
    );

    // Too few words for a story: the button waits and the list says why.
    await check(host, 'Apple');
    await check(host, 'Bright');
    expect(buttonByText(host, 'AI story')?.disabled).toBe(true);
    expect(host.querySelector('.list-feedback')?.textContent).toContain(
      'An AI story uses 5 to 20 words (selected: 2).',
    );

    for (const headword of ['River', 'Quiet', 'word0']) await check(host, headword);
    expect(host.querySelector('.list-feedback')?.textContent).not.toContain('An AI story');
    await click(buttonByText(host, 'AI story'));
    expect(router.currentRoute.value.path).toBe('/practice/stories');
    expect(router.currentRoute.value.query).toEqual({ words: 'apple,river,bright,quiet,word0' });

    await click(host.querySelector('.word-selection-bar input'));
    expect(buttonByText(host, 'AI story')?.disabled).toBe(true);
    expect(host.querySelector('.list-feedback')?.textContent).toContain(
      'An AI story uses 5 to 20 words (selected: 25).',
    );
  });

  it('still says what was removed when the list becomes empty', async () => {
    api.listErrorWords.mockResolvedValue(page([SAMPLE[0]!]));
    api.removeErrorWords.mockResolvedValue({ removed: 1 });
    const { host } = await mountView();

    await check(host, 'Apple');
    await click(buttonByText(host, 'Remove (1)'));
    confirmRequire.mock.calls[0]?.[0].accept?.();
    await flushPromises();

    expect(host.textContent).toContain('No mistakes yet');
    expect(host.querySelector('.list-feedback')?.textContent).toContain(
      'Removed from the mistake book: 1.',
    );
    expect(api.listErrorWords).toHaveBeenCalledOnce();
  });

  it('loads the remaining words when every loaded row was removed', async () => {
    const first = Array.from({ length: 50 }, (_unused, index) => mistake(`word${index}`));
    const rest = Array.from({ length: 20 }, (_unused, index) => mistake(`more${index}`));
    api.listErrorWords.mockResolvedValueOnce(page(first, 70)).mockResolvedValueOnce(page(rest, 20));
    api.removeErrorWords.mockResolvedValue({ removed: 50 });
    const { host } = await mountView();

    await click(host.querySelector('.word-selection-bar input'));
    await click(buttonByText(host, 'Remove (50)'));
    confirmRequire.mock.calls[0]?.[0].accept?.();
    await flushPromises();

    expect(api.listErrorWords).toHaveBeenCalledTimes(2);
    expect(api.listErrorWords).toHaveBeenLastCalledWith({ page: 1, pageSize: 50 });
    expect(host.textContent).not.toContain('No mistakes yet');
    expect(host.querySelectorAll('.word-list-row')).toHaveLength(20);
    expect(host.querySelector('.list-feedback')?.textContent).toContain(
      'Removed from the mistake book: 50.',
    );
  });

  it('opens typing practice with the mistake words', async () => {
    const { host, router } = await mountView();

    await click(buttonByText(host, 'Typing practice'));

    expect(router.currentRoute.value.path).toBe('/practice/session/typing');
    expect(router.currentRoute.value.query).toEqual({ source: 'errors', mode: 'normal' });
  });
});

describe('PracticeMistakesView — tabs', () => {
  it('mounts the sentence panel the first time its tab is opened, also by keyboard', async () => {
    const { host } = await mountView();
    expect(host.querySelector('.sentence-mistakes-stub')).toBeNull();

    const [wordsTab, sentencesTab] = [...host.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(sentencesTab?.textContent).toContain('Sentences');
    wordsTab?.focus();
    wordsTab?.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(sentencesTab);
    sentencesTab?.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true }));
    await vi.dynamicImportSettled();
    await flushPromises();

    expect(sentencesTab?.getAttribute('aria-selected')).toBe('true');
    expect(host.querySelector('.sentence-mistakes-stub')).not.toBeNull();

    await click(wordsTab);
    expect(host.querySelector('.sentence-mistakes-stub')).not.toBeNull();
    expect(rowOf(host, 'Apple')).toBeDefined();
  });

  it('opens the sentence tab from the query', async () => {
    const { host } = await mountView({ tab: 'sentences' });
    await vi.dynamicImportSettled();
    await flushPromises();
    expect(host.querySelector('.sentence-mistakes-stub')).not.toBeNull();
  });

  it('keeps the tab and the query together while the view is shown', async () => {
    const { host, router, push } = await mountView({ tab: 'sentences' });
    await vi.dynamicImportSettled();
    await flushPromises();
    const replace = vi.spyOn(router, 'replace');
    const selectedTab = () =>
      host.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim();

    // Switching tabs replaces the query, so coming back from a session opens the same tab.
    await click(host.querySelectorAll('[role="tab"]')[0]);
    expect(router.currentRoute.value.query).toEqual({ tab: 'words' });
    expect(replace).toHaveBeenCalledOnce();
    expect(push).not.toHaveBeenCalled();

    // A link without the tab (the section navigation) opens the word tab.
    await router.push('/practice/mistakes?tab=sentences');
    await flushPromises();
    expect(selectedTab()).toBe('Sentences');
    await router.push('/practice/mistakes');
    await flushPromises();
    expect(selectedTab()).toBe('Words');
  });
});
