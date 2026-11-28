import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { defineComponent, h } from 'vue';
import type { ConfirmationOptions } from 'primevue/confirmationoptions';
import PracticeBookDetailView from 'src/pages/practice-page/views/PracticeBookDetailView.vue';
import { providePracticePage } from 'src/composables/practice-page/usePracticePage';
import type { WordBookDetail } from 'src/models/practice';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useVocabularyStore } from 'src/stores/vocabulary';
import { toLocalDate } from 'src/utils/practice-dates';
import {
  makeBookDetail,
  makeLearnerState,
  makePracticeWord,
  makeSession,
  makeWordSessionState,
} from './practice-fixtures';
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

/** IELTS with chapter 1 done (87 %), chapter 2 unfinished and last studied, chapter 3 untouched. */
function ieltsBook(overrides: Partial<WordBookDetail> = {}): WordBookDetail {
  const book = makeBookDetail(3, {
    lastStudiedAt: '2026-11-26T08:00:00.000Z',
    lastChapterId: 102,
    skippedWords: 1716,
    progress: { learnedWords: 62, masteredWords: 9, completedChapters: 1 },
    ...overrides,
  });
  const [first, second] = book.chapters;
  if (first) {
    Object.assign(first, {
      learnedWords: 50,
      masteredWords: 9,
      lastAccuracy: 0.87,
      completed: true,
    });
  }
  if (second) {
    Object.assign(second, {
      learnedWords: 12,
      unfinishedSessionId: 77,
      unfinishedCompleted: 12,
      unfinishedTotal: 40,
    });
  }
  return book;
}

function customBook(): WordBookDetail {
  const book = makeBookDetail(1, {
    id: 201,
    kind: 'custom',
    title: 'My words',
    description: 'Words from unit 1',
    wordOrder: 'original',
    skipTags: [],
  });
  delete book.builtinKey;
  delete book.examTag;
  return book;
}

/** The book page needs the practice page context its dispatcher provides. */
const DetailHost = defineComponent({
  name: 'DetailHost',
  setup() {
    providePracticePage();
    return () => h(PracticeBookDetailView);
  },
});

async function mountBook(book: WordBookDetail): Promise<MountedPractice> {
  api.getBook.mockResolvedValue({ book });
  const result = mountPractice(DetailHost, {
    route: { path: `/practice/books/${book.id}`, params: { bookId: String(book.id) } },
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

const buttonByText = (root: ParentNode | null, text: string): HTMLElement | undefined =>
  [...(root ?? document.body).querySelectorAll<HTMLElement>('button')].find((button) =>
    button.textContent?.includes(text),
  );

const cards = (host: HTMLElement): HTMLElement[] => [
  ...host.querySelectorAll<HTMLElement>('.chapter-card'),
];

const menuLabels = (): string[] =>
  [...document.body.querySelectorAll('.p-menu .p-menu-item-content')].map(
    (item) => item.textContent?.trim() ?? '',
  );

async function openMenu(card: HTMLElement | undefined): Promise<void> {
  await click(card?.querySelector('.chapter-card__menu'));
}

async function chooseMenuItem(card: HTMLElement | undefined, label: string): Promise<void> {
  await openMenu(card);
  const item = [...document.body.querySelectorAll('.p-menu .p-menu-item-content')].find(
    (entry) => entry.textContent?.trim() === label,
  );
  await click(item);
}

function lastConfirmation(): ConfirmationOptions {
  const options = confirmRequire.mock.calls.at(-1)?.[0] as ConfirmationOptions | undefined;
  expect(options, 'a confirmation was requested').toBeDefined();
  return options ?? {};
}

const sessionStart = (overrides: Record<string, unknown>) => ({
  kind: 'chapter',
  bookId: 1,
  mode: 'dictation',
  localDate: toLocalDate(),
  shuffle: false,
  dailyLimit: 100,
  ...overrides,
});

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.startSession.mockResolvedValue(
    makeWordSessionState(3, { session: makeSession({ id: 900 }) }),
  );
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('PracticeBookDetailView', () => {
  it('shows the book, its progress and the state of every chapter', async () => {
    const { host } = await mountBook(ieltsBook());

    expect(api.getBook).toHaveBeenCalledWith(1);
    const header = host.querySelector('.book-detail-header');
    expect(header?.querySelector('h2')?.textContent).toBe('IELTS vocabulary');
    for (const fact of [
      '150 words',
      '3 chapters',
      '50 words per chapter · By frequency',
      '1716 basic words skipped',
      '62 / 150 words learned',
      '9 mastered',
      '1 / 3 chapters done',
    ]) {
      expect(header?.textContent).toContain(fact);
    }
    expect(buttonByText(header, 'Continue Chapter 2')).toBeDefined();
    // The switch says what it is now, so it is no aria-pressed toggle.
    expect(buttonByText(header, 'In my library')?.hasAttribute('aria-pressed')).toBe(false);
    expect(buttonByText(header, 'Delete')).toBeUndefined();

    const [first, second, third] = cards(host);
    expect(first?.querySelector('.chapter-card__open')?.textContent?.trim()).toBe('Chapter 1');
    expect(first?.textContent).toContain('50 learned · 9 mastered');
    expect(first?.querySelector('.chapter-card__badge--accuracy')?.textContent).toContain(
      'Last accuracy: 87%',
    );
    // The unfinished session holds 40 words (it skipped the chapter's mastered ones).
    expect(second?.textContent).toContain('Unfinished 12/40');
    expect(second?.textContent).toContain('Last studied');
    expect(third?.querySelector('.chapter-card__badges')).toBeNull();
  });

  it('opens the unfinished session of a chapter instead of starting a new one', async () => {
    const { host, push } = await mountBook(ieltsBook());

    await click(cards(host)[1]?.querySelector('.chapter-card__open'));

    expect(api.startSession).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith('/practice/session/words?session=77');
  });

  it('starts a new session for a chapter without an unfinished one', async () => {
    const { host, push } = await mountBook(ieltsBook());

    await click(cards(host)[2]?.querySelector('.chapter-card__open'));

    expect(api.startSession).toHaveBeenCalledWith(sessionStart({ chapterId: 103 }));
    expect(push).toHaveBeenCalledWith('/practice/session/words?session=900');
  });

  it('offers to include mastered words when every word of the chapter is mastered', async () => {
    api.startSession.mockRejectedValueOnce(new ApiError('all', 409, 'all_mastered'));
    const { host, push } = await mountBook(ieltsBook());

    await click(cards(host)[2]?.querySelector('.chapter-card__open'));
    const notice = host.querySelector('.book-launch-notice');
    expect(notice?.getAttribute('role')).toBe('alert');
    expect(notice?.textContent).toContain('“Chapter 3” could not be started.');
    expect(notice?.textContent).toContain('Every word in this chapter is already mastered.');
    expect(push).not.toHaveBeenCalled();

    await click(buttonByText(notice, 'Include mastered words'));

    expect(api.startSession).toHaveBeenLastCalledWith(
      sessionStart({ chapterId: 103, includeMastered: true }),
    );
    expect(push).toHaveBeenCalledWith('/practice/session/words?session=900');
    expect(host.querySelector('.book-launch-notice')).toBeNull();
  });

  it('shows other start errors without the mastered-words retry', async () => {
    api.startSession.mockRejectedValueOnce(new ApiError('none', 409, 'no_words_available'));
    const { host } = await mountBook(ieltsBook());

    await click(cards(host)[2]?.querySelector('.chapter-card__open'));

    const notice = host.querySelector('.book-launch-notice');
    expect(notice?.textContent).toContain('There are no words to practice here right now.');
    expect(buttonByText(notice, 'Include mastered words')).toBeUndefined();
    await click(notice?.querySelector('button[aria-label="Close"]'));
    expect(host.querySelector('.book-launch-notice')).toBeNull();
  });

  it('restarts a chapter or starts it in a chosen mode from the chapter menu', async () => {
    const { host } = await mountBook(ieltsBook());

    await openMenu(cards(host)[1]);
    expect(menuLabels()).toEqual([
      'Start over',
      'Smart mode',
      'Dictation',
      'Recall spelling',
      'Listen and choose',
      'Read and choose',
      'Walkman',
      'Word list',
      'Mark all as known',
      'Typing practice with this chapter',
      'AI example sentences',
    ]);
    expect(document.body.querySelector('.p-menu-submenu-label')?.textContent).toBe(
      'Practice in a mode',
    );
    await click(
      [...document.body.querySelectorAll('.p-menu-item-content')].find(
        (item) => item.textContent?.trim() === 'Start over',
      ),
    );
    expect(api.startSession).toHaveBeenLastCalledWith(sessionStart({ chapterId: 102 }));

    await chooseMenuItem(cards(host)[0], 'Recall spelling');
    expect(api.startSession).toHaveBeenLastCalledWith(
      sessionStart({ chapterId: 101, mode: 'recall' }),
    );
    await openMenu(cards(host)[0]);
    expect(menuLabels()).not.toContain('Start over');
  });

  it('marks a whole chapter as known only after confirming', async () => {
    api.bulkSetMastery.mockResolvedValue({ updated: 41 });
    const { host } = await mountBook(ieltsBook());

    await chooseMenuItem(cards(host)[0], 'Mark all as known');
    const confirmation = lastConfirmation();
    expect(confirmation.group).toBe('practice');
    expect(confirmation.header).toBe('Mark the whole chapter as known?');
    expect(confirmation.message).toContain('All 50 words of Chapter 1 will be marked as known.');
    expect(api.bulkSetMastery).not.toHaveBeenCalled();

    confirmation.accept?.();
    await flushPromises();

    expect(api.bulkSetMastery).toHaveBeenCalledWith({ chapterId: 101, mastered: true });
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success', summary: '41 words marked as known' }),
    );
    expect(api.getBook).toHaveBeenCalledTimes(2);
  });

  it('does nothing when marking as known is cancelled', async () => {
    const { host } = await mountBook(ieltsBook());

    await chooseMenuItem(cards(host)[0], 'Mark all as known');
    lastConfirmation().reject?.();
    await flushPromises();

    expect(api.bulkSetMastery).not.toHaveBeenCalled();
  });

  it('links a chapter to typing practice and to AI example sentences', async () => {
    const { host, push, router } = await mountBook(ieltsBook());

    await chooseMenuItem(cards(host)[0], 'Typing practice with this chapter');
    expect(push).toHaveBeenLastCalledWith(
      '/practice/session/typing?source=chapter&mode=normal&book=1&chapter=101',
    );

    await chooseMenuItem(cards(host)[0], 'AI example sentences');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/practice/stories');
    expect(router.currentRoute.value.query).toEqual({ examples: '1:101' });
  });

  it('lists the words of a chapter with pronunciation and learner state', async () => {
    api.getChapterWords.mockResolvedValue({
      book: { id: 1, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' },
      chapter: { id: 101, position: 1 },
      words: [
        makePracticeWord({
          headword: 'apple',
          state: makeLearnerState({ wordKey: 'apple', isMastered: true }),
        }),
        makePracticeWord({
          headword: 'river',
          state: makeLearnerState({ wordKey: 'river', inErrorBook: true, isFavorite: true }),
        }),
      ],
    });
    const { host } = await mountBook(ieltsBook());

    await chooseMenuItem(cards(host)[0], 'Word list');

    expect(api.getChapterWords).toHaveBeenCalledWith(1, 101);
    const dialog = document.body.querySelector('.p-dialog');
    expect(dialog?.querySelector('.p-dialog-title')?.textContent).toBe('Words of Chapter 1');
    const rows = [...(dialog?.querySelectorAll('.chapter-words__item') ?? [])];
    expect(
      rows.map((row) => row.querySelector('.practice-word-row__headword')?.textContent),
    ).toEqual(['apple', 'river']);
    expect(rows[0]?.textContent).toContain('n. 苹果');
    expect(rows[0]?.textContent).toContain('/ˈapple/');
    expect(rows[0]?.textContent).toContain('Long-term');
    expect(rows[1]?.textContent).toContain('In mistake book');
    expect(rows[1]?.textContent).toContain('Saved');
    expect(rows[0]?.querySelector('button[aria-label="Play audio"]')).not.toBeNull();
  });

  it('re-chapters a built-in book with the chosen size, order and skipped lists', async () => {
    const book = ieltsBook();
    api.rechapterBook.mockResolvedValue({
      book: { ...book, wordsPerChapter: 100, wordOrder: 'alphabet', chapterCount: 2 },
    });
    const { host } = await mountBook(book);

    await click(buttonByText(host, 'Re-chapter'));
    const dialog = document.body.querySelector('.p-dialog');
    expect(dialog?.querySelector('.p-dialog-title')?.textContent).toBe('Re-chapter word book');
    expect(
      [...(dialog?.querySelectorAll('.book-choice-group__pill') ?? [])].map(
        (pill) => pill.textContent,
      ),
    ).toEqual([
      '15',
      '30',
      '50',
      '100',
      '200',
      'Custom',
      'By frequency',
      'Alphabetical',
      'Shuffled',
    ]);
    expect(dialog?.textContent).toContain(
      'Leave out the words of “High school entrance exam vocabulary”',
    );
    expect(dialog?.textContent).toContain(
      'Leave out the words of “College entrance exam vocabulary”',
    );

    const radios = [...(dialog?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? [])];
    radios.find((radio) => radio.value === '100')?.click();
    radios.find((radio) => radio.value === 'alphabet')?.click();
    const checkboxes = [
      ...(dialog?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? []),
    ];
    expect(checkboxes.map((box) => box.checked)).toEqual([true, true]);
    checkboxes[1]?.click();
    await flushPromises();

    await click(buttonByText(dialog?.querySelector('.p-dialog-footer') ?? null, 'Re-chapter'));
    expect(lastConfirmation().header).toBe('Re-chapter this word book?');
    expect(api.rechapterBook).not.toHaveBeenCalled();
    lastConfirmation().accept?.();
    await flushPromises();

    expect(api.rechapterBook).toHaveBeenCalledWith(1, {
      wordsPerChapter: 100,
      wordOrder: 'alphabet',
      skipTags: ['zk'],
    });
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ summary: 'The word book now has 2 chapters' }),
    );
    expect(host.querySelector('.book-detail-header')?.textContent).toContain(
      '100 words per chapter · Alphabetical',
    );
  });

  it('re-chapters a custom book without skipped lists and deletes it after confirming', async () => {
    const book = customBook();
    api.rechapterBook.mockResolvedValue({ book });
    api.deleteBook.mockResolvedValue(undefined);
    const { host, push, router } = await mountBook(book);
    const replace = vi.spyOn(router, 'replace');
    expect(host.querySelector('.book-detail-header')?.textContent).toContain('Words from unit 1');

    await click(buttonByText(host, 'Re-chapter'));
    const dialog = document.body.querySelector('.p-dialog');
    expect(dialog?.textContent).toContain('Original order');
    expect(dialog?.querySelector('input[type="checkbox"]')).toBeNull();
    await click(buttonByText(dialog?.querySelector('.p-dialog-footer') ?? null, 'Re-chapter'));
    lastConfirmation().accept?.();
    await flushPromises();
    expect(api.rechapterBook).toHaveBeenCalledWith(201, {
      wordsPerChapter: 50,
      wordOrder: 'original',
    });

    await click(buttonByText(host.querySelector('.book-detail-header'), 'Delete'));
    const confirmation = lastConfirmation();
    expect(confirmation.message).toContain('“My words” and its chapters will be deleted.');
    expect(confirmation.acceptProps).toEqual(expect.objectContaining({ severity: 'danger' }));
    confirmation.accept?.();
    await flushPromises();

    expect(api.deleteBook).toHaveBeenCalledWith(201);
    // The deleted book's page is replaced: Back must not lead to "not found".
    expect(replace).toHaveBeenCalledWith('/practice/books');
    expect(push).not.toHaveBeenCalledWith('/practice/books');
  });

  it('adds a built-in book to the library from its header', async () => {
    const book = ieltsBook({ inLibrary: false });
    api.patchBook.mockResolvedValue({ book: { ...book, inLibrary: true } });
    const { host } = await mountBook(book);

    await click(buttonByText(host.querySelector('.book-detail-header'), 'Add to my library'));

    expect(api.patchBook).toHaveBeenCalledWith(1, { inLibrary: true });
    expect(buttonByText(host, 'In my library')).toBeDefined();
    expect(cards(host)).toHaveLength(3);
  });

  it('shows a missing book as an error with a way back', async () => {
    api.getBook.mockRejectedValue(new ApiError('gone', 404, 'book_not_found'));
    const result = mountPractice(DetailHost, {
      route: { path: '/practice/books/9', params: { bookId: '9' } },
    });
    mounted.push(result);
    await flushPromises();

    expect(result.host.querySelector('[role="alert"]')?.textContent).toContain(
      'This word book could not be found.',
    );
    await click(buttonByText(result.host, 'All word books'));
    expect(result.push).toHaveBeenCalledWith('/practice/books');
  });
});

describe('PracticeBookDetailView — continue and chapter state', () => {
  /** IELTS where chapter 1 is done, chapter 2 has no session and chapter 3 is untouched. */
  function bookWithoutUnfinished(second: Partial<WordBookDetail['chapters'][number]> = {}) {
    const book = ieltsBook();
    const chapter = book.chapters[1];
    if (chapter) {
      delete chapter.unfinishedSessionId;
      delete chapter.unfinishedCompleted;
      delete chapter.unfinishedTotal;
      Object.assign(chapter, second);
    }
    return book;
  }

  it('shows a completed chapter without answered words as done', async () => {
    const book = ieltsBook();
    Object.assign(book.chapters[2] ?? {}, { completed: true });
    const { host } = await mountBook(book);

    const badge = cards(host)[2]?.querySelector('.chapter-card__badge--accuracy');
    expect(badge?.textContent).toContain('Done');
  });

  it('continues past a chapter whose words are all mastered', async () => {
    const { host } = await mountBook(bookWithoutUnfinished({ masteredWords: 50 }));
    const header = host.querySelector('.book-detail-header');

    await click(buttonByText(header, 'Continue Chapter 3'));

    expect(api.startSession).toHaveBeenCalledWith(sessionStart({ chapterId: 103 }));
  });

  it('continues in dictation when the last mode was walkman, a chapter card keeps walkman', async () => {
    usePracticePreferencesStore().setLastWordMode('walkman');
    const { host } = await mountBook(bookWithoutUnfinished());

    await click(buttonByText(host.querySelector('.book-detail-header'), 'Continue Chapter 2'));
    expect(api.startSession).toHaveBeenLastCalledWith(
      sessionStart({ chapterId: 102, mode: 'dictation' }),
    );

    await click(cards(host)[2]?.querySelector('.chapter-card__open'));
    expect(api.startSession).toHaveBeenLastCalledWith(
      sessionStart({ chapterId: 103, mode: 'walkman' }),
    );
  });

  it('mirrors a whole chapter marked as known in the reader without sending it again', async () => {
    api.bulkSetMastery.mockResolvedValue({ updated: 2 });
    api.getChapterWords.mockResolvedValue({
      book: { id: 1, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' },
      chapter: { id: 101, position: 1 },
      words: [makePracticeWord({ entryId: 501 }), makePracticeWord({ entryId: 502 })],
    });
    const vocabulary = useVocabularyStore();
    const { host } = await mountBook(ieltsBook());

    await chooseMenuItem(cards(host)[0], 'Mark all as known');
    lastConfirmation().accept?.();
    await flushPromises();

    expect(api.getChapterWords).toHaveBeenCalledWith(1, 101);
    expect(vocabulary.isMastered(501)).toBe(true);
    expect(vocabulary.isMastered(502)).toBe(true);
    expect(vocabulary.isMasteryPending(501)).toBe(false);
    expect(api.setMastery).not.toHaveBeenCalled();
    expect(api.getBook).toHaveBeenCalledTimes(2);
  });

  it('keeps the re-chapter dialog open while the request runs, even on Escape', async () => {
    let fail: (error: unknown) => void = () => undefined;
    api.rechapterBook.mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    const { host } = await mountBook(ieltsBook());
    await click(buttonByText(host, 'Re-chapter'));
    const footer = document.body.querySelector('.p-dialog .p-dialog-footer');
    await click(buttonByText(footer, 'Re-chapter'));
    lastConfirmation().accept?.();
    await flushPromises();

    const escape = () =>
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
    escape();
    // Longer than a leave transition takes in jsdom.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.body.querySelector('.p-dialog')).not.toBeNull();

    fail(new ApiError('none', 400, 'no_words'));
    await flushPromises();
    expect(document.body.querySelector('.p-dialog [role="alert"]')?.textContent).toContain(
      'No valid words were found.',
    );

    escape();
    await vi.waitFor(() => expect(document.body.querySelector('.p-dialog')).toBeNull());
  });
});
