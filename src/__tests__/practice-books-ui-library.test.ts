import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import PracticeBooksView from 'src/pages/practice-page/views/PracticeBooksView.vue';
import type { WordBookDetail, WordBookSummary } from 'src/models/practice';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { makeBookDetail } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
vi.mock('src/composables/useToastHistory', () => ({
  useToastWithHistory: () => ({ add: vi.fn() }),
}));

const api = vi.mocked(PracticeApi);

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function summaryOf(detail: WordBookDetail): WordBookSummary {
  const { chapters: _chapters, ...summary } = detail;
  return summary;
}

function customBook(): WordBookDetail {
  const book = makeBookDetail(2, {
    id: 201,
    kind: 'custom',
    title: 'My words',
    wordOrder: 'original',
    skipTags: [],
    wordCount: 60,
  });
  delete book.builtinKey;
  delete book.examTag;
  return book;
}

const IELTS = makeBookDetail(3, {
  id: 181,
  lastStudiedAt: '2026-11-26T08:00:00.000Z',
  skippedWords: 1716,
  progress: { learnedWords: 30, masteredWords: 5, completedChapters: 1 },
});
const TOEFL = makeBookDetail(2, {
  id: 182,
  title: 'TOEFL',
  builtinKey: 'toefl',
  examTag: 'toefl',
  inLibrary: false,
});

function mountView(): MountedPractice {
  const result = mountPractice(PracticeBooksView, { route: { path: '/practice/books' } });
  mounted.push(result);
  return result;
}

async function click(element: Element | null | undefined): Promise<void> {
  expect(element, 'element to click').toBeTruthy();
  element?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await flushPromises();
}

const buttonByText = (root: ParentNode, text: string): HTMLElement | undefined =>
  [...root.querySelectorAll<HTMLElement>('button')].find((button) =>
    button.textContent?.includes(text),
  );

const titles = (root: ParentNode, selector: string): string[] =>
  [...root.querySelectorAll(selector)].map((node) => node.textContent?.trim() ?? '');

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listBooks.mockResolvedValue({
    books: [summaryOf(IELTS), summaryOf(TOEFL), summaryOf(customBook())],
  });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('PracticeBooksView', () => {
  it('shows a loading state, then my library and every built-in book', async () => {
    let resolve: (value: { books: WordBookSummary[] }) => void = () => undefined;
    api.listBooks.mockReturnValueOnce(new Promise((done) => (resolve = done)));
    const { host } = mountView();
    await flushPromises();
    expect(host.textContent).toContain('Loading…');

    resolve({ books: [summaryOf(IELTS), summaryOf(TOEFL), summaryOf(customBook())] });
    await flushPromises();

    expect(api.listBooks).toHaveBeenCalledTimes(1);
    expect(titles(host, 'h2')).toEqual(['My library', 'All word books']);
    // The studied built-in book comes first; the custom book is always in the library.
    expect(titles(host, '.book-library-card__title')).toEqual(['IELTS vocabulary', 'My words']);
    expect(titles(host, '.book-catalog-item__title')).toEqual([
      'IELTS vocabulary',
      'TOEFL vocabulary',
    ]);
    const ielts = host.querySelector('.book-library-card');
    expect(ielts?.textContent).toContain('30 / 150 words learned');
    expect(ielts?.textContent).toContain('5 mastered');
    expect(ielts?.textContent).toContain('1 / 3 chapters done');
    expect(ielts?.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('20');
    expect(host.querySelector('.book-catalog-item')?.textContent).toContain(
      '1716 basic words skipped',
    );
    expect(host.textContent).not.toContain('bun run dictionary:import');
  });

  it('explains how to get the built-in books when the dictionary is empty', async () => {
    api.listBooks.mockResolvedValue({ books: [summaryOf(customBook())] });
    const { host } = mountView();
    await flushPromises();

    const notice = host.querySelector('.books-dictionary-notice');
    expect(notice?.textContent).toContain('Built-in word books are not available yet');
    expect(notice?.querySelector('code')?.textContent).toBe('bun run dictionary:import');
    expect(notice?.textContent).toContain('Custom word books work without the dictionary.');
    expect(host.querySelector('.book-catalog-item')).toBeNull();
    expect(titles(host, '.book-library-card__title')).toEqual(['My words']);

    await click(notice?.querySelector('button'));
    expect(document.body.querySelector('.p-dialog')?.textContent).toContain('Create word book');
  });

  it('says the library is empty only while built-in books can be added', async () => {
    api.listBooks.mockResolvedValueOnce({ books: [summaryOf(TOEFL)] });
    const first = mountView();
    await flushPromises();
    expect(first.host.textContent).toContain('Your library is empty.');
    expect(first.host.querySelector('.books-dictionary-notice')).toBeNull();
    first.unmount();

    api.listBooks.mockResolvedValueOnce({ books: [] });
    const second = mountView();
    await flushPromises();
    expect(second.host.querySelector('.books-dictionary-notice')).not.toBeNull();
    expect(second.host.textContent).not.toContain('Your library is empty.');
  });

  it('never shows a failed load as empty and retries it', async () => {
    api.listBooks.mockRejectedValueOnce(new ApiError('down', 0, 'network'));
    const { host } = mountView();
    await flushPromises();

    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Cannot reach the server');
    expect(host.querySelector('.book-library-card')).toBeNull();
    expect(host.textContent).not.toContain('Your library is empty');

    await click(buttonByText(host, 'Retry'));
    expect(api.listBooks).toHaveBeenCalledTimes(2);
    expect(titles(host, '.book-library-card__title')).toEqual(['IELTS vocabulary', 'My words']);
  });

  it('adds a built-in book to my library', async () => {
    api.patchBook.mockResolvedValue({ book: { ...summaryOf(TOEFL), inLibrary: true } });
    const { host } = mountView();
    await flushPromises();

    const toefl = host.querySelectorAll('.book-catalog-item')[1];
    const toggle = buttonByText(toefl ?? host, 'Add to my library');
    // The text changes with the state, so the switch is no aria-pressed toggle; it names its book.
    expect(toggle?.hasAttribute('aria-pressed')).toBe(false);
    expect(toggle?.getAttribute('aria-label')).toBe('Add to my library: TOEFL vocabulary');
    await click(toggle);

    expect(api.patchBook).toHaveBeenCalledWith(182, { inLibrary: true });
    expect(titles(host, '.book-library-card__title')).toContain('TOEFL vocabulary');
    expect(buttonByText(toefl ?? host, 'In my library')?.getAttribute('aria-label')).toBe(
      'In my library: TOEFL vocabulary',
    );
  });

  it('opens a book from its title', async () => {
    const { host, push } = mountView();
    await flushPromises();

    await click(host.querySelectorAll('.book-catalog-item__title')[1]);
    expect(push).toHaveBeenCalledWith('/practice/books/182');
  });

  it('continues a library book in its unfinished chapter session', async () => {
    const detail = makeBookDetail(3, { id: 181, lastChapterId: 102 });
    detail.chapters[1] = {
      ...detail.chapters[1]!,
      unfinishedSessionId: 77,
      unfinishedCompleted: 4,
    };
    api.getBook.mockResolvedValue({ book: detail });
    const { host, push } = mountView();
    await flushPromises();
    const button = buttonByText(host.querySelector('.book-library-card') ?? host, 'Continue');
    expect(button?.getAttribute('aria-label')).toBe('Continue: IELTS vocabulary');

    await click(button);

    expect(api.getBook).toHaveBeenCalledWith(181);
    expect(api.startSession).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith('/practice/session/words?session=77');
  });

  it('starts the next open chapter and shows a failed start inline', async () => {
    const detail = makeBookDetail(3, { id: 181, lastChapterId: 101 });
    detail.chapters[0] = { ...detail.chapters[0]!, lastAccuracy: 0.9, completed: true };
    api.getBook.mockResolvedValue({ book: detail });
    api.startSession.mockRejectedValueOnce(new ApiError('all', 409, 'all_mastered'));
    const { host } = mountView();
    await flushPromises();

    await click(buttonByText(host.querySelector('.book-library-card') ?? host, 'Continue'));

    expect(api.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'chapter', bookId: 181, chapterId: 102 }),
    );
    const notice = host.querySelector('.book-launch-notice');
    expect(notice?.textContent).toContain('“IELTS vocabulary” could not be started.');
    expect(notice?.textContent).toContain('Every word in this chapter is already mastered');
  });
});
