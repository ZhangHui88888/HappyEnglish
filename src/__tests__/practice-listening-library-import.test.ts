import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { defineComponent, h } from 'vue';
import ConfirmDialog from 'primevue/confirmdialog';
import type {
  ChapterImportResult,
  ListeningMaterialDetail,
  ListeningMaterialSummary,
} from 'src/models/practice-listening';
import PracticeListeningView from 'src/pages/practice-page/views/PracticeListeningView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const api = vi.mocked(PracticeListeningApi);

const ViewInPage = defineComponent({
  name: 'ViewInPage',
  setup: () => () => [h(PracticeListeningView), h(ConfirmDialog, { group: 'practice' })],
});

const EXISTING: ListeningMaterialSummary = {
  id: 9,
  sourceType: 'chapter',
  title: 'Chapter 2',
  bookId: 'book-a',
  chapterId: 'chapter-2',
  bookTitle: 'Novel A',
  sentenceCount: 30,
  wordCount: 400,
  createdAt: '2026-11-20T12:00:00.000Z',
  progress: { rated: 5, understood: 5, fuzzy: 0, lost: 0, dictated: 0 },
};

function importResult(
  status: ChapterImportResult['status'],
  overrides: Partial<ListeningMaterialDetail> = {},
): ChapterImportResult {
  return {
    status,
    material: {
      ...EXISTING,
      id: 21,
      title: 'Chapter 1',
      chapterId: 'chapter-1',
      sentenceCount: 20,
      sentences: [],
      names: [],
      ...overrides,
    },
  };
}

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function mountView(query: Record<string, string> = {}): MountedPractice {
  const result = mountPractice(ViewInPage, { route: { path: '/practice/listening', query } });
  mounted.push(result);
  return result;
}

const all = (selector: string): HTMLElement[] => [
  ...document.body.querySelectorAll<HTMLElement>(selector),
];
const withText = (selector: string, text: string): HTMLElement | undefined =>
  all(selector).find((element) => element.textContent?.includes(text));
const notice = (): string =>
  document.body.querySelector('.listening-import-notice')?.textContent ?? '';

async function click(element: HTMLElement | undefined): Promise<void> {
  expect(element, 'element to click').toBeDefined();
  element?.click();
  await flushPromises();
}

/** A dialog leaves with a transition that ends after a few animation frames. */
async function waitForDialogToClose(): Promise<void> {
  await vi.waitFor(() => expect(document.body.querySelector('.p-dialog')).toBeNull());
}

/** Opens the chapter dialog and the chapter list of "Novel A". */
async function openChapters(): Promise<void> {
  await click(withText('.practice-section-header button', 'From a novel chapter'));
  await click(withText('.listening-candidate--book', 'Novel A'));
}

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listMaterials.mockResolvedValue({ materials: [EXISTING] });
  api.listCandidateBooks.mockResolvedValue({
    books: [{ bookId: 'book-a', bookTitle: 'Novel A', translatedChapters: 2 }],
  });
  api.listChapterCandidates.mockResolvedValue({
    chapters: [
      {
        bookId: 'book-a',
        bookTitle: 'Novel A',
        chapterId: 'chapter-1',
        chapterTitle: 'Chapter 1',
        translatedParagraphs: 40,
      },
      {
        bookId: 'book-a',
        bookTitle: 'Novel A',
        chapterId: 'chapter-2',
        chapterTitle: 'Chapter 2',
        translatedParagraphs: 21,
        materialId: 9,
      },
    ],
  });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('listening view: importing a novel chapter', () => {
  it('lists novels, then their chapters with paragraph counts and import marks', async () => {
    mountView();
    await flushPromises();

    await click(withText('.practice-section-header button', 'From a novel chapter'));
    // PrimeVue focuses the dialog once its enter transition has ended (a few animation frames
    // later); the focus checks below must not start before that.
    await vi.waitFor(() =>
      expect(document.querySelector('.p-dialog')?.contains(document.activeElement)).toBe(true),
    );
    expect(withText('.listening-candidate--book', 'Novel A')?.textContent).toContain(
      '2 chapters with English text',
    );
    await click(withText('.listening-candidate--book', 'Novel A'));

    expect(api.listChapterCandidates).toHaveBeenCalledWith('book-a');
    const rows = all('.listening-chapters .listening-candidate').map((row) => ({
      title: row.querySelector('.listening-candidate__title')?.textContent?.trim(),
      meta: row
        .querySelector('.listening-candidate__meta')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
      action: row.querySelector('button')?.textContent?.trim(),
    }));
    expect(rows).toEqual([
      { title: 'Chapter 1', meta: '40 paragraphs with English text', action: 'Import' },
      {
        title: 'Chapter 2',
        meta: '21 paragraphs with English text Imported',
        action: 'Import again',
      },
    ]);
    // Every row has the same button: its accessible name says which chapter it imports.
    expect(
      all('.listening-chapters .listening-candidate button').map((button) =>
        button.getAttribute('aria-label'),
      ),
    ).toEqual(['Import: Chapter 1', 'Import again: Chapter 2']);
    // The book button that had the focus is gone: the novel's title takes it.
    await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe('Novel A'));
    expect(document.activeElement?.classList.contains('listening-chapters__book')).toBe(true);

    await click(withText('.listening-chapters button', 'All novels'));
    const book = withText('.listening-candidate--book', 'Novel A');
    expect(book).toBeDefined();
    await vi.waitFor(() => expect(document.activeElement).toBe(book));
    expect(api.listCandidateBooks).toHaveBeenCalledTimes(1);
  });

  it('explains when no novel has a chapter with English text', async () => {
    api.listCandidateBooks.mockResolvedValue({ books: [] });
    mountView();
    await flushPromises();

    await click(withText('.practice-section-header button', 'From a novel chapter'));

    expect(
      withText('.p-dialog', 'None of your novels has a chapter with English text'),
    ).toBeDefined();
  });

  it('imports the picked chapter and offers its three modes', async () => {
    api.importChapter.mockResolvedValue(importResult('created'));
    const { push } = mountView();
    await flushPromises();

    await openChapters();
    await click(
      withText('.listening-chapters .listening-candidate', 'Chapter 1')?.querySelector('button') ??
        undefined,
    );

    expect(api.importChapter).toHaveBeenCalledWith({ bookId: 'book-a', chapterId: 'chapter-1' });
    expect(notice()).toContain('“Chapter 1” is ready: 20 sentences.');
    expect(api.listMaterials).toHaveBeenCalledTimes(2);

    await click(withText('.listening-import-notice button', 'Sentence dictation'));
    expect(push).toHaveBeenLastCalledWith('/practice/session/listening?material=21&mode=dictation');
  });

  it('reports a reused and a replaced import', async () => {
    api.importChapter
      .mockResolvedValueOnce(importResult('reused'))
      .mockResolvedValueOnce(importResult('replaced'));
    mountView();
    await flushPromises();

    await openChapters();
    await click(withText('.listening-chapters button', 'Import again'));
    expect(notice()).toContain('“Chapter 1” was imported before. Your progress is kept.');
    await waitForDialogToClose();

    // Reopened, the dialog still shows the chapters of the novel picked before.
    await click(withText('.practice-section-header button', 'From a novel chapter'));
    await click(withText('.listening-chapters button', 'Import again'));
    expect(notice()).toContain('“Chapter 1” now uses the current chapter text.');
    expect(api.importChapter).toHaveBeenCalledTimes(2);
  });

  it('asks before importing a changed chapter again and replaces it when confirmed', async () => {
    api.importChapter
      .mockRejectedValueOnce(new ApiError('changed', 409, 'material_changed'))
      .mockResolvedValueOnce(importResult('replaced', { id: 9, title: 'Chapter 2' }));
    mountView();
    await flushPromises();

    await openChapters();
    await click(withText('.listening-chapters button', 'Import again'));

    expect(notice()).toContain('Choose in the dialog whether to import it again.');
    expect(withText('.p-confirmdialog-message', 'resets the listening progress')).toBeDefined();
    await click(withText('.p-confirmdialog-accept-button', 'Import again and reset'));

    expect(api.importChapter).toHaveBeenNthCalledWith(1, {
      bookId: 'book-a',
      chapterId: 'chapter-2',
    });
    expect(api.importChapter).toHaveBeenNthCalledWith(2, {
      bookId: 'book-a',
      chapterId: 'chapter-2',
      replace: true,
    });
    expect(notice()).toContain('“Chapter 2” now uses the current chapter text.');
  });

  it('keeps the old material when the replacement is declined', async () => {
    api.importChapter.mockRejectedValueOnce(new ApiError('changed', 409, 'material_changed'));
    const { push } = mountView();
    await flushPromises();

    await openChapters();
    await click(withText('.listening-chapters button', 'Import again'));
    await click(all('.p-confirmdialog-reject-button')[0]);

    expect(api.importChapter).toHaveBeenCalledTimes(1);
    expect(notice()).toContain('The chapter was not imported again.');
    await click(withText('.listening-import-notice button', 'Audio playback'));
    expect(push).toHaveBeenLastCalledWith('/practice/session/listening?material=9&mode=playback');
  });

  it('explains a chapter without English text and offers no retry', async () => {
    api.importChapter.mockRejectedValue(new ApiError('no english', 400, 'chapter_not_translated'));
    mountView({ book: 'book-a', chapter: 'chapter-6' });
    await flushPromises();

    expect(notice()).toContain('This chapter has no English text yet.');
    expect(notice()).toContain('Translate this chapter in the reader');
    expect(withText('.listening-import-notice button', 'Retry')).toBeUndefined();
  });

  it('retries a failed import', async () => {
    api.importChapter
      .mockRejectedValueOnce(new ApiError('down', 0, 'network'))
      .mockResolvedValueOnce(importResult('created'));
    mountView();
    await flushPromises();

    await openChapters();
    await click(withText('.listening-chapters button', 'Import'));
    expect(notice()).toContain('Cannot reach the server');

    await click(withText('.listening-import-notice button', 'Retry'));

    expect(api.importChapter).toHaveBeenCalledTimes(2);
    expect(notice()).toContain('is ready');
  });
});

describe('listening view: arriving from the reader', () => {
  it('imports the chapter of the query right away', async () => {
    let resolve: (result: ChapterImportResult) => void = () => undefined;
    api.importChapter.mockReturnValue(new Promise((done) => (resolve = done)));
    const { push } = mountView({ book: 'book-a', chapter: 'chapter-1' });
    await flushPromises();

    expect(api.importChapter).toHaveBeenCalledTimes(1);
    expect(api.importChapter).toHaveBeenCalledWith({ bookId: 'book-a', chapterId: 'chapter-1' });
    expect(notice()).toContain('Importing the chapter you were reading…');

    resolve(importResult('created'));
    await flushPromises();
    expect(notice()).toContain('“Chapter 1” is ready: 20 sentences.');
    await click(withText('.listening-import-notice button', 'Marking'));
    expect(push).toHaveBeenLastCalledWith('/practice/session/listening?material=21&mode=marking');
  });

  it('imports an arrival once: the URL drops book and chapter when the import settled', async () => {
    api.importChapter.mockResolvedValue(importResult('created'));
    const first = mountView({ book: 'book-a', chapter: 'chapter-1' });
    const replace = vi.spyOn(first.router, 'replace');
    await flushPromises();

    expect(replace).toHaveBeenCalledWith('/practice/listening');
    expect(first.router.currentRoute.value.fullPath).toBe('/practice/listening');
    expect(notice()).toContain('“Chapter 1” is ready');

    // A remount (window resize, coming back from a session) on that URL imports nothing.
    first.unmount();
    mountView();
    await flushPromises();
    expect(api.importChapter).toHaveBeenCalledTimes(1);
  });

  it('lets the arrival go after a declined replacement too', async () => {
    api.importChapter.mockRejectedValue(new ApiError('changed', 409, 'material_changed'));
    const { router } = mountView({ book: 'book-a', chapter: 'chapter-2' });
    await flushPromises();
    expect(router.currentRoute.value.query.book).toBe('book-a');

    await click(all('.p-confirmdialog-reject-button')[0]);

    expect(notice()).toContain('The chapter was not imported again.');
    expect(router.currentRoute.value.fullPath).toBe('/practice/listening');
    expect(api.importChapter).toHaveBeenCalledTimes(1);
  });

  it('never pulls the learner back when they left before the import ended', async () => {
    let resolve: (result: ChapterImportResult) => void = () => undefined;
    api.importChapter.mockReturnValue(new Promise((done) => (resolve = done)));
    const { router } = mountView({ book: 'book-a', chapter: 'chapter-1' });
    await flushPromises();

    await router.push('/practice/typing');
    resolve(importResult('created'));
    await flushPromises();

    expect(router.currentRoute.value.fullPath).toBe('/practice/typing');
  });

  it('shows the new title in the notice after its material was renamed', async () => {
    const imported = importResult('created').material;
    api.importChapter.mockResolvedValue(importResult('created'));
    api.listMaterials.mockResolvedValue({ materials: [EXISTING, imported] });
    api.renameMaterial.mockResolvedValue({ material: { ...imported, title: 'The kidnapping' } });
    mountView({ book: 'book-a', chapter: 'chapter-1' });
    await flushPromises();
    expect(notice()).toContain('“Chapter 1” is ready');

    await click(
      all('button').find((button) => button.getAttribute('aria-label') === 'Rename “Chapter 1”'),
    );
    // The title field takes the focus when the dialog opens.
    const input = document.body.querySelector<HTMLInputElement>('.p-dialog input');
    expect(document.activeElement).toBe(input);
    if (input) {
      input.value = 'The kidnapping';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await flushPromises();
    await click(all('.p-dialog button').find((button) => button.textContent?.trim() === 'Save'));

    expect(notice()).toContain('“The kidnapping” is ready');
    expect(notice()).not.toContain('“Chapter 1”');
  });

  it('does nothing without both ids', async () => {
    mountView({ book: 'book-a' });
    await flushPromises();

    expect(api.importChapter).not.toHaveBeenCalled();
    expect(notice()).toBe('');
  });

  it('can dismiss the notice', async () => {
    api.importChapter.mockResolvedValue(importResult('reused'));
    mountView({ book: 'book-a', chapter: 'chapter-1' });
    await flushPromises();

    expect(notice()).toContain('was imported before');
    const dismiss = document.body.querySelector<HTMLElement>(
      '.listening-import-notice [aria-label="Dismiss message"]',
    );
    await click(dismiss ?? undefined);

    expect(document.body.querySelector('.listening-import-notice')).toBeNull();
    // The focus does not fall to the page body with the button that had it.
    expect(document.activeElement?.textContent?.trim()).toBe('From a novel chapter');
  });
});
