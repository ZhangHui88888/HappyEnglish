import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { defineComponent, h } from 'vue';
import type { ConfirmationOptions } from 'primevue/confirmationoptions';
import PracticeBookDetailView from 'src/pages/practice-page/views/PracticeBookDetailView.vue';
import PracticeBooksView from 'src/pages/practice-page/views/PracticeBooksView.vue';
import { providePracticePage } from 'src/composables/practice-page/usePracticePage';
import type { WordBookDetail, WordBookSaveResult } from 'src/models/practice';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { makeBookDetail } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const { toastAdd, confirmRequire } = vi.hoisted(() => ({
  toastAdd: vi.fn(),
  confirmRequire: vi.fn(),
}));
vi.mock('src/composables/useToastHistory', () => ({
  useToastWithHistory: () => ({ add: toastAdd }),
}));
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: confirmRequire, close: vi.fn() }),
}));

const api = vi.mocked(PracticeApi);

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function customBook(overrides: Partial<WordBookDetail> = {}): WordBookDetail {
  const book = makeBookDetail(2, {
    id: 301,
    kind: 'custom',
    title: 'My list',
    wordOrder: 'original',
    skipTags: [],
    wordCount: 4,
    chapterCount: 2,
    ...overrides,
  });
  delete book.builtinKey;
  delete book.examTag;
  return book;
}

function saveResult(overrides: Partial<WordBookSaveResult> = {}): WordBookSaveResult {
  return { book: customBook(), duplicates: 0, invalidLines: [], unmatched: [], ...overrides };
}

function mount(component: Parameters<typeof mountPractice>[0], path: string, bookId?: string) {
  const result = mountPractice(component, {
    route: { path, ...(bookId ? { params: { bookId } } : {}) },
  });
  mounted.push(result);
  return result;
}

/** The book page needs the practice page context its dispatcher provides. */
const DetailHost = defineComponent({
  name: 'DetailHost',
  setup() {
    providePracticePage();
    return () => h(PracticeBookDetailView);
  },
});

async function click(element: Element | null | undefined): Promise<void> {
  expect(element, 'element to click').toBeTruthy();
  element?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await flushPromises();
}

async function fill(element: Element | null | undefined, value: string): Promise<void> {
  const isField = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
  expect(isField, 'text field to fill').toBe(true);
  if (!isField) return;
  element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
  await flushPromises();
}

const dialog = (): HTMLElement | null => document.body.querySelector<HTMLElement>('.p-dialog');

const buttonByText = (root: ParentNode | null, text: string): HTMLElement | undefined =>
  [...(root ?? document.body).querySelectorAll<HTMLElement>('button')].find((button) =>
    button.textContent?.includes(text),
  );

const byLabel = <T extends Element>(label: string): T | null =>
  dialog()?.querySelector<T>(`[aria-label="${label}"]`) ?? null;

function titleInput(): HTMLInputElement | null {
  const label = [...(dialog()?.querySelectorAll('label') ?? [])].find(
    (entry) => entry.textContent?.trim() === 'Title',
  );
  const id = label?.getAttribute('for');
  return id ? (document.getElementById(id) as HTMLInputElement | null) : null;
}

/** The options of the newest confirmation request. */
function lastConfirmation(): ConfirmationOptions {
  const options = confirmRequire.mock.calls.at(-1)?.[0] as ConfirmationOptions | undefined;
  expect(options, 'a confirmation was requested').toBeDefined();
  return options ?? {};
}

async function openCreateDialog(): Promise<MountedPractice> {
  const view = mount(PracticeBooksView, '/practice/books');
  await flushPromises();
  await click(buttonByText(view.host, 'Create word book'));
  return view;
}

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listBooks.mockResolvedValue({ books: [] });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('custom word book dialog', () => {
  it('validates the draft before anything is sent', async () => {
    await openCreateDialog();
    expect(dialog()?.querySelector('.p-dialog-title')?.textContent).toBe('Create word book');
    expect(dialog()?.textContent).toContain('One word per line.');

    await click(buttonByText(dialog(), 'Save'));

    expect(api.createBook).not.toHaveBeenCalled();
    expect(dialog()?.textContent).toContain('Enter a title.');
    expect(dialog()?.textContent).toContain('Enter at least one word.');
  });

  it('builds chapters from the blocks, saves and shows what the server reports', async () => {
    api.createBook.mockResolvedValue(
      saveResult({ duplicates: 1, invalidLines: ['放弃'], unmatched: ['zzqx'] }),
    );
    const { push } = await openCreateDialog();

    await fill(titleInput(), '  My list ');
    await fill(byLabel('Words of chapter 1'), 'abandon 放弃\ncommittee\n\nkiwi');
    expect(dialog()?.textContent).toContain('Lines: 3');

    await click(buttonByText(dialog(), 'Add chapter'));
    await fill(byLabel('Title of chapter 2'), 'Unit 2');
    await fill(byLabel('Words of chapter 2'), 'date');
    expect(dialog()?.textContent).toContain('Lines in total: 4');
    await click(byLabel('Move chapter 2 up'));
    expect(byLabel<HTMLInputElement>('Title of chapter 1')?.value).toBe('Unit 2');

    const hundred = [
      ...(dialog()?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? []),
    ].find((radio) => radio.value === '100');
    hundred?.click();
    await flushPromises();
    await click(buttonByText(dialog(), 'Save'));

    expect(api.createBook).toHaveBeenCalledWith({
      title: 'My list',
      wordsPerChapter: 100,
      chapters: [{ title: 'Unit 2', text: 'date' }, { text: 'abandon 放弃\ncommittee\n\nkiwi' }],
    });
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success', summary: 'Word book saved: 4 words' }),
    );
    expect(api.listBooks).toHaveBeenCalledTimes(2);
    expect(dialog()?.querySelector('.p-dialog-title')?.textContent).toBe('Word book saved');
    const summary = dialog()?.querySelector('.custom-book-summary');
    expect(summary?.textContent).toContain('4 words in 2 chapters');
    expect(summary?.textContent).toContain('Repeated words left out: 1');
    expect(summary?.querySelector('.custom-book-summary__items--invalid')?.textContent).toContain(
      '放弃',
    );
    expect(summary?.querySelector('.custom-book-summary__items--unmatched')?.textContent).toContain(
      'zzqx',
    );

    await click(buttonByText(dialog(), 'Open word book'));
    expect(push).toHaveBeenCalledWith('/practice/books/301');
  });

  it('keeps the focus on a moved chapter and on the chapter after a removed one', async () => {
    await openCreateDialog();
    await fill(byLabel('Words of chapter 1'), 'apple');
    await click(buttonByText(dialog(), 'Add chapter'));
    await fill(byLabel('Words of chapter 2'), 'river');
    await click(buttonByText(dialog(), 'Add chapter'));
    await fill(byLabel('Words of chapter 3'), 'stone');

    // Chapter 2 becomes chapter 1, where "up" is disabled: the focus moves to its "down" button.
    await click(byLabel('Move chapter 2 up'));
    expect(byLabel<HTMLTextAreaElement>('Words of chapter 1')?.value).toBe('river');
    expect(document.activeElement).toBe(byLabel('Move chapter 1 down'));

    // Moving it down again keeps the focus on the same button of the moved chapter.
    await click(byLabel('Move chapter 1 down'));
    expect(byLabel<HTMLTextAreaElement>('Words of chapter 2')?.value).toBe('river');
    expect(document.activeElement).toBe(byLabel('Move chapter 2 down'));

    // Removing chapter 2 focuses the title of the chapter that took its place.
    await click(byLabel('Remove chapter 2'));
    expect(byLabel<HTMLTextAreaElement>('Words of chapter 2')?.value).toBe('stone');
    expect(document.activeElement).toBe(byLabel('Title of chapter 2'));
  });

  it('opens the new book right away when there is nothing to report', async () => {
    api.createBook.mockResolvedValue(saveResult());
    const { push } = await openCreateDialog();

    await fill(titleInput(), 'Quick list');
    await fill(byLabel('Words of chapter 1'), 'apple');
    await click(buttonByText(dialog(), 'Save'));

    expect(api.createBook).toHaveBeenCalledWith({
      title: 'Quick list',
      wordsPerChapter: 50,
      chapters: [{ text: 'apple' }],
    });
    expect(push).toHaveBeenCalledWith('/practice/books/301');
  });

  it('shows a rejected save inside the dialog', async () => {
    api.createBook.mockRejectedValue(new ApiError('no words', 400, 'no_words'));
    await openCreateDialog();

    await fill(titleInput(), 'Broken');
    await fill(byLabel('Words of chapter 1'), '123');
    await click(buttonByText(dialog(), 'Save'));

    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      'No valid words were found.',
    );
    expect(toastAdd).not.toHaveBeenCalled();
  });

  it('asks before closing with unsaved edits', async () => {
    await openCreateDialog();
    await fill(titleInput(), 'Draft');

    await click(buttonByText(dialog(), 'Cancel'));
    expect(lastConfirmation()).toEqual(
      expect.objectContaining({ group: 'practice', header: 'Discard your changes?' }),
    );
    lastConfirmation().reject?.();
    await flushPromises();
    expect(titleInput()?.value).toBe('Draft');

    await click(buttonByText(dialog(), 'Cancel'));
    lastConfirmation().accept?.();
    await vi.waitFor(() => expect(dialog()).toBeNull());
  });

  it('edits a custom book from its stored source after confirming the rebuild', async () => {
    const book = customBook({ id: 201, title: 'My words' });
    api.getBook.mockResolvedValue({ book });
    api.getBookSource.mockResolvedValue({
      input: {
        title: 'My words',
        description: 'Unit words',
        wordsPerChapter: 30,
        chapters: [{ title: 'Unit 1', text: 'apple\nriver' }],
      },
    });
    api.updateBook.mockResolvedValue(saveResult({ book: { ...book, title: 'My words 2' } }));
    const { host } = mount(DetailHost, '/practice/books/201', '201');
    await flushPromises();

    await click(buttonByText(host, 'Edit'));
    expect(api.getBookSource).toHaveBeenCalledWith(201);
    expect(dialog()?.querySelector('.p-dialog-title')?.textContent).toBe('Edit word book');
    expect(dialog()?.textContent).toContain('Saving rebuilds every chapter of this book');
    expect(titleInput()?.value).toBe('My words');
    expect(byLabel<HTMLInputElement>('Title of chapter 1')?.value).toBe('Unit 1');
    expect(byLabel<HTMLTextAreaElement>('Words of chapter 1')?.value).toBe('apple\nriver');

    await fill(titleInput(), 'My words 2');
    await click(buttonByText(dialog(), 'Save'));
    expect(lastConfirmation().header).toBe('Save and rebuild the chapters?');
    expect(api.updateBook).not.toHaveBeenCalled();
    lastConfirmation().accept?.();
    await flushPromises();

    expect(api.updateBook).toHaveBeenCalledWith(201, {
      title: 'My words 2',
      description: 'Unit words',
      wordsPerChapter: 30,
      chapters: [{ title: 'Unit 1', text: 'apple\nriver' }],
    });
    await vi.waitFor(() => expect(dialog()).toBeNull());
    expect(host.querySelector('.book-detail-header__title')?.textContent).toBe('My words 2');
  });
});
