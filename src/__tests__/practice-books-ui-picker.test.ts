import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import PracticeChapterPicker from 'src/components/practice/PracticeChapterPicker.vue';
import type { WordBookDetail, WordBookSummary, WordChapterRef } from 'src/models/practice';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { makeBookDetail } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const api = vi.mocked(PracticeApi);

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function summaryOf(detail: WordBookDetail): WordBookSummary {
  const { chapters: _chapters, ...summary } = detail;
  return summary;
}

/** Chapter ids are 101… for IELTS, 201… for TOEFL and 301… for the custom book. */
const IELTS = makeBookDetail(3);
const TOEFL = makeBookDetail(2, {
  id: 2,
  title: 'TOEFL',
  builtinKey: 'toefl',
  examTag: 'toefl',
  inLibrary: false,
});
TOEFL.chapters = TOEFL.chapters.map((chapter) => ({ ...chapter, id: chapter.id + 100 }));
const CUSTOM = makeBookDetail(2, { id: 3, kind: 'custom', title: 'My words', inLibrary: false });
delete CUSTOM.builtinKey;
CUSTOM.chapters = CUSTOM.chapters.map((chapter) => ({ ...chapter, id: chapter.id + 200 }));
CUSTOM.chapters[0] = { ...CUSTOM.chapters[0]!, title: 'Unit 1' };

function mount(props: Record<string, unknown>): MountedPractice {
  const result = mountPractice(PracticeChapterPicker, { props });
  mounted.push(result);
  return result;
}

/** A parent that binds both models, as plan-ui and typing-ui will. */
function mountBound(
  multiple: boolean,
  bookId: number | undefined,
  chapters: WordChapterRef[] = [],
) {
  const book = ref(bookId);
  const picked = ref<WordChapterRef[]>(chapters);
  const onBook = vi.fn((value: number | undefined) => {
    book.value = value;
  });
  const onChapters = vi.fn((value: WordChapterRef[]) => {
    picked.value = value;
  });
  const Host = defineComponent({
    name: 'PickerHost',
    setup: () => () =>
      h(PracticeChapterPicker, {
        multiple,
        bookId: book.value,
        chapters: picked.value,
        'onUpdate:bookId': onBook,
        'onUpdate:chapters': onChapters,
      }),
  });
  const result = mountPractice(Host);
  mounted.push(result);
  return { ...result, book, picked, onBook, onChapters };
}

/** Opens the book select and picks the option with this label (PrimeVue selects on mousedown). */
async function pickBook(host: HTMLElement, label: string): Promise<void> {
  await click(host.querySelector('.p-select'));
  const option = [...document.body.querySelectorAll<HTMLElement>('.p-select-option')].find(
    (entry) => entry.textContent?.trim() === label,
  );
  expect(option, `option ${label}`).toBeTruthy();
  option?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  await flushPromises();
}

async function click(element: Element | null | undefined): Promise<void> {
  expect(element, 'element to click').toBeTruthy();
  element?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await flushPromises();
}

const chapterButtons = (host: HTMLElement): HTMLElement[] => [
  ...host.querySelectorAll<HTMLElement>('.chapter-picker__chapter'),
];

const buttonByText = (root: ParentNode, text: string): HTMLElement | undefined =>
  [...root.querySelectorAll<HTMLElement>('button')].find(
    (button) => button.textContent?.trim() === text,
  );

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listBooks.mockResolvedValue({
    books: [summaryOf(IELTS), summaryOf(TOEFL), summaryOf(CUSTOM)],
  });
  api.getBook.mockImplementation((bookId: number) =>
    Promise.resolve({ book: [IELTS, TOEFL, CUSTOM].find((book) => book.id === bookId) ?? IELTS }),
  );
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('PracticeChapterPicker', () => {
  it('lists library books first and emits the chosen book with no chapters', async () => {
    const onBook = vi.fn();
    const onChapters = vi.fn();
    const { host } = mount({ 'onUpdate:bookId': onBook, 'onUpdate:chapters': onChapters });
    await flushPromises();

    expect(api.listBooks).toHaveBeenCalledTimes(1);
    expect(api.getBook).not.toHaveBeenCalled();
    expect(host.querySelector('.p-select-label')?.textContent).toContain('Choose a word book');
    expect(host.textContent).toContain('Choose a word book to see its chapters.');

    await click(host.querySelector('.p-select'));
    const groups = [...document.body.querySelectorAll('.p-select-option-group')].map((group) =>
      group.textContent?.trim(),
    );
    expect(groups).toEqual(['My library', 'Other word books']);
    const options = [...document.body.querySelectorAll<HTMLElement>('.p-select-option')];
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      'IELTS vocabulary',
      'My words',
      'TOEFL vocabulary',
    ]);

    // PrimeVue's Select picks an option on mousedown.
    options[2]?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flushPromises();

    expect(onBook).toHaveBeenCalledWith(2);
    expect(onChapters).toHaveBeenCalledWith([]);
  });

  it('loads the chapters of the book and picks exactly one in single mode', async () => {
    const onChapters = vi.fn();
    const { host } = mount({ bookId: 3, 'onUpdate:chapters': onChapters });
    await flushPromises();

    expect(api.getBook).toHaveBeenCalledWith(3);
    expect(host.querySelector('.p-select-label')?.textContent).toContain('My words');
    expect(chapterButtons(host).map((button) => button.textContent?.trim())).toEqual([
      'Unit 1',
      'Chapter 2',
    ]);
    expect(buttonByText(host, 'Select all')).toBeUndefined();

    await click(chapterButtons(host)[0]);
    expect(onChapters).toHaveBeenLastCalledWith([{ id: 301, position: 1, title: 'Unit 1' }]);
    await click(chapterButtons(host)[1]);
    expect(onChapters).toHaveBeenLastCalledWith([{ id: 302, position: 2 }]);
  });

  it('clears the chosen chapter when it is picked again in single mode', async () => {
    const { host, picked, onBook } = mountBound(false, 1, [{ id: 102, position: 2 }]);
    await flushPromises();

    await click(chapterButtons(host)[1]);
    expect(picked.value).toEqual([]);
    expect(chapterButtons(host)[1]?.getAttribute('aria-pressed')).toBe('false');
    expect(onBook).not.toHaveBeenCalled();

    await click(chapterButtons(host)[1]);
    expect(picked.value).toEqual([{ id: 102, position: 2 }]);
  });

  it('toggles several chapters in position order in multiple mode', async () => {
    const { host, picked } = mountBound(true, 1);
    await flushPromises();

    await click(chapterButtons(host)[2]);
    await click(chapterButtons(host)[0]);
    expect(picked.value).toEqual([
      { id: 101, position: 1 },
      { id: 103, position: 3 },
    ]);
    expect(chapterButtons(host).map((button) => button.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'true',
    ]);
    expect(host.textContent).toContain('2 selected');

    await click(chapterButtons(host)[0]);
    expect(picked.value).toEqual([{ id: 103, position: 3 }]);

    await click(buttonByText(host, 'Select all'));
    expect(picked.value.map((chapter) => chapter.id)).toEqual([101, 102, 103]);
    await click(buttonByText(host, 'Clear'));
    expect(picked.value).toEqual([]);
  });

  it('deselects the chapters when another book is picked, not when the same book is', async () => {
    const { host, book, picked, onBook, onChapters } = mountBound(false, 1, [
      { id: 102, position: 2 },
    ]);
    await flushPromises();
    expect(chapterButtons(host)[1]?.getAttribute('aria-pressed')).toBe('true');

    await pickBook(host, 'IELTS vocabulary');
    expect(onBook).not.toHaveBeenCalled();
    expect(onChapters).not.toHaveBeenCalled();
    expect(picked.value).toEqual([{ id: 102, position: 2 }]);

    await pickBook(host, 'My words');
    expect(onBook.mock.calls).toEqual([[3]]);
    expect(onChapters.mock.calls).toEqual([[[]]]);
    expect(book.value).toBe(3);
    expect(api.getBook).toHaveBeenLastCalledWith(3);
    expect(chapterButtons(host).map((button) => button.getAttribute('aria-pressed'))).toEqual([
      'false',
      'false',
    ]);
  });

  it('clears the book and its chapters with the clear button', async () => {
    const { host, book, picked, onBook, onChapters } = mountBound(true, 1, [
      { id: 101, position: 1 },
      { id: 103, position: 3 },
    ]);
    await flushPromises();

    await click(host.querySelector('[data-pc-section="clearicon"]'));

    expect(onBook.mock.calls).toEqual([[undefined]]);
    expect(onChapters.mock.calls).toEqual([[[]]]);
    expect(book.value).toBeUndefined();
    expect(picked.value).toEqual([]);
    expect(host.textContent).toContain('Choose a word book to see its chapters.');
  });

  it('drops chapters of the previous book when the parent switches the book itself', async () => {
    const { host, book, picked } = mountBound(false, 1, [{ id: 102, position: 2 }]);
    await flushPromises();

    book.value = 2;
    await flushPromises();

    expect(api.getBook).toHaveBeenLastCalledWith(2);
    expect(picked.value).toEqual([]);
    expect(chapterButtons(host).map((button) => button.textContent?.trim())).toEqual([
      'Chapter 1',
      'Chapter 2',
    ]);
  });

  it('keeps chapters set together with their book and empties them when the book is unset', async () => {
    const { book, picked, onChapters } = mountBound(true, undefined);
    await flushPromises();

    book.value = 3;
    picked.value = [{ id: 301, position: 1, title: 'Unit 1' }];
    await flushPromises();
    expect(onChapters).not.toHaveBeenCalled();
    expect(picked.value).toEqual([{ id: 301, position: 1, title: 'Unit 1' }]);

    book.value = undefined;
    await flushPromises();
    expect(onChapters.mock.calls).toEqual([[[]]]);
    expect(picked.value).toEqual([]);
  });

  it('shows failed loads with a retry instead of an empty list', async () => {
    api.listBooks.mockRejectedValueOnce(new ApiError('down', 0, 'network'));
    api.getBook.mockRejectedValueOnce(new ApiError('gone', 404, 'book_not_found'));
    const { host } = mount({ bookId: 1 });
    await flushPromises();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Cannot reach the server');
    await click(buttonByText(host, 'Retry'));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'This word book could not be found.',
    );
    await click(buttonByText(host, 'Retry'));
    expect(chapterButtons(host)).toHaveLength(3);
  });
});
