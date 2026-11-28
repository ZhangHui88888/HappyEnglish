import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import messages from 'src/i18n';
import type { DailyStat, StatsOverview, WordBookDetail } from 'src/models/practice';
import type { PlanRange } from 'src/models/practice-plan';
import PracticeHubView from 'src/pages/practice-page/views/PracticeHubView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { toLocalDate } from 'src/utils/practice-dates';
import { makeBookDetail, makeSession, makeWordSessionState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
// The review card belongs to the statistics task and loads itself; the hub only places it.
vi.mock('src/components/practice/PracticeReviewCard.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    __esModule: true,
    default: defineComponent({
      name: 'PracticeReviewCardStub',
      render: () => h('section', { class: 'stub-review-card' }),
    }),
  };
});

const EN = messages['en-US'].practice;
const TODAY = toLocalDate();
const MINUTE = 60_000;
const STUDIED_AT = '2026-11-27T09:00:00.000Z';

let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

/** IELTS with three chapters of 50 words, studied before; chapter 1 was studied last. */
function studiedBook(overrides: Partial<WordBookDetail> = {}): WordBookDetail {
  return makeBookDetail(3, {
    lastStudiedAt: STUDIED_AT,
    lastChapterId: 101,
    progress: { learnedWords: 60, masteredWords: 12, completedChapters: 1 },
    ...overrides,
  });
}

/** Chapter 1 was completed last time, so the book goes on with chapter 2. */
function bookAfterChapterOne(): WordBookDetail {
  const book = studiedBook();
  book.chapters[0] = {
    ...book.chapters[0]!,
    lastAccuracy: 0.9,
    lastSessionAt: STUDIED_AT,
    completed: true,
  };
  return book;
}

function day(date: string, words: number): DailyStat {
  return {
    date,
    words,
    newWords: 0,
    attempts: words,
    correct: words,
    activeMs: words * MINUTE,
    sessions: words > 0 ? 1 : 0,
  };
}

function overview(): StatsOverview {
  const daily = [0, 0, 40, 0, 0, 0, 12].map((words, index) => day(`2026-11-2${index + 2}`, words));
  return {
    today: { ...day('2026-11-28', 12), newWords: 3, activeMs: 25 * MINUTE },
    totals: { words: 1234, activeMs: 600 * MINUTE, sessions: 30, activeDays: 12 },
    streakDays: 4,
    daily,
    byKind: [],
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

function planOfToday(): PlanRange {
  return {
    tasks: [
      {
        id: 2,
        title: 'Daily review',
        taskType: 'review',
        startDate: TODAY,
        repeatRule: 'daily',
        resource: {},
        note: '',
        isTemplate: false,
      },
    ],
    completions: [],
    doneHints: [],
  };
}

const pending = <T>(): Promise<T> =>
  new Promise<T>(() => {
    // Never settles: the request is still running.
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(PracticeApi.listBooks).mockResolvedValue({ books: [studiedBook()] });
  vi.mocked(PracticeApi.getBook).mockResolvedValue({ book: studiedBook() });
  vi.mocked(PracticeApi.getStats).mockResolvedValue(overview());
  vi.mocked(PracticeApi.listSessions).mockResolvedValue({ sessions: [makeSession({ id: 7 })] });
  vi.mocked(PracticeApi.startSession).mockResolvedValue(
    makeWordSessionState(3, { session: makeSession({ id: 77 }) }),
  );
  vi.mocked(PracticePlanApi.getPlanRange).mockImplementation(() => Promise.resolve(planOfToday()));
  vi.mocked(PracticeListeningApi.listMaterials).mockResolvedValue({ materials: [] });
  warn = vi.spyOn(console, 'warn');
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  const warnings = warn.mock.calls.map((call) => String(call[0]));
  warn.mockRestore();
  expect(
    warnings.filter((line) => line.includes('[intlify]') || line.includes('[Vue warn]')),
  ).toEqual([]);
});

async function settle(): Promise<void> {
  await flushPromises();
  await flushPromises();
}

async function mountHub(locale?: string): Promise<HTMLElement> {
  mounted = mountPractice(PracticeHubView, {
    route: { path: '/practice' },
    ...(locale ? { locale } : {}),
  });
  await settle();
  return mounted.host;
}

const text = (node: Element | null | undefined): string =>
  node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

/** The card whose heading is `title`. */
function card(host: HTMLElement, title: string): HTMLElement {
  const heading = [...host.querySelectorAll('h2')].find((node) => text(node) === title);
  const section = heading?.closest('section');
  if (!section) throw new Error(`No card titled "${title}"`);
  return section;
}

function button(root: HTMLElement, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(
    (node) => text(node) === label || node.getAttribute('aria-label') === label,
  );
  if (!found) throw new Error(`No button "${label}"`);
  return found;
}

const continueCard = (host: HTMLElement): HTMLElement => card(host, EN.hub.continue.title);
const todayCard = (host: HTMLElement): HTMLElement => card(host, EN.hub.today.title);
const entryCard = (host: HTMLElement): HTMLElement => card(host, EN.hub.entries.title);
const tileOf = (host: HTMLElement, key: string): HTMLElement | null =>
  entryCard(host).querySelector(`[data-entry="${key}"]`);

describe('PracticeHubView', () => {
  it('places the cards in order, continue and review first, and loads each once', async () => {
    const host = await mountHub();
    const cards = [...(host.querySelector('.practice-hub__grid')?.children ?? [])];
    expect(cards.map((node) => text(node.querySelector('h2')) || node.className)).toEqual([
      EN.hub.continue.title,
      'stub-review-card',
      EN.hub.today.title,
      EN.hub.plan.title,
      EN.hub.entries.title,
      EN.hub.recent.title,
    ]);
    expect(cards.map((node) => node.classList.contains('practice-hub__wide'))).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
    ]);
    expect(PracticeApi.getStats).toHaveBeenCalledTimes(1);
    expect(PracticeApi.getStats).toHaveBeenCalledWith({ days: 7 });
    expect(PracticeApi.listBooks).toHaveBeenCalled();
    expect(PracticeApi.getBook).toHaveBeenCalledWith(1);
    expect(PracticePlanApi.getPlanRange).toHaveBeenCalledWith(TODAY, TODAY);
    expect(PracticeApi.listSessions).toHaveBeenCalledWith({ limit: 8 });
  });

  it('shows each card loading on its own while the entry tiles are already usable', async () => {
    vi.mocked(PracticeApi.listBooks).mockReturnValue(pending());
    vi.mocked(PracticeApi.getStats).mockReturnValue(pending());
    vi.mocked(PracticePlanApi.getPlanRange).mockReturnValue(pending());
    vi.mocked(PracticeApi.listSessions).mockReturnValue(pending());
    const host = await mountHub();
    expect(host.querySelectorAll('.practice-async-state--loading')).toHaveLength(4);
    expect(entryCard(host).querySelectorAll('.hub-tile__link')).toHaveLength(12);
    expect(entryCard(host).querySelector('.hub-tile__count')).toBeNull();
  });

  it('keeps every action reachable with the keyboard', async () => {
    const host = await mountHub();
    const controls = [...host.querySelectorAll<HTMLElement>('a, button, input')];
    // 2 continue actions, the stats link, 13 entry links, 1 continue in the recent list.
    expect(controls.length).toBeGreaterThanOrEqual(17);
    expect(controls.filter((node) => node.tabIndex < 0)).toEqual([]);
    expect(
      [...host.querySelectorAll('a')].filter((link) => !link.getAttribute('href')?.startsWith('/')),
    ).toEqual([]);
    const sentences = tileOf(host, 'mistakes')?.querySelector<HTMLAnchorElement>(
      '.hub-tile__extra',
    );
    sentences?.focus();
    expect(document.activeElement).toBe(sentences);
  });
});

describe('continue card', () => {
  it('reopens the unfinished session of the chapter studied last', async () => {
    const book = studiedBook();
    book.chapters[0] = {
      ...book.chapters[0]!,
      unfinishedSessionId: 55,
      unfinishedMode: 'dictation',
      unfinishedCompleted: 12,
      unfinishedTotal: 40,
    };
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book });
    const host = await mountHub();
    const section = continueCard(host);
    expect(text(section.querySelector('h3'))).toBe('IELTS vocabulary');
    expect([...section.querySelectorAll('.hub-continue__facts li')].map(text)).toEqual([
      '60 / 150 words learned',
      '12 mastered',
      '1 / 3 chapters done',
    ]);
    expect(section.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('40');
    expect([...section.querySelectorAll('.hub-continue__next p')].map(text)).toEqual([
      'Up next: Chapter 1',
      // The session holds 40 words: it left out the chapter's mastered ones.
      'Unfinished: 12 / 40 words',
    ]);
    button(section, 'Continue Chapter 1').click();
    await settle();
    expect(mounted?.push).toHaveBeenCalledWith('/practice/session/words?session=55');
    expect(PracticeApi.startSession).not.toHaveBeenCalled();
  });

  it('starts the next open chapter after the one completed last', async () => {
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book: bookAfterChapterOne() });
    const host = await mountHub();
    const section = continueCard(host);
    expect(text(section.querySelector('.hub-continue__next'))).toBe('Up next: Chapter 2');
    button(section, 'Continue Chapter 2').click();
    await settle();
    expect(PracticeApi.startSession).toHaveBeenCalledWith({
      kind: 'chapter',
      bookId: 1,
      chapterId: 102,
      mode: 'dictation',
      localDate: TODAY,
      shuffle: false,
      dailyLimit: 100,
    });
    expect(mounted?.push).toHaveBeenCalledWith('/practice/session/words?session=77');
  });

  it('offers to start a library book that was never studied', async () => {
    const fresh = makeBookDetail(3);
    vi.mocked(PracticeApi.listBooks).mockResolvedValue({ books: [fresh] });
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book: fresh });
    const host = await mountHub();
    button(continueCard(host), 'Start Chapter 1').click();
    await settle();
    expect(PracticeApi.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'chapter', bookId: 1, chapterId: 101 }),
    );
  });

  it('asks to choose a word book when the library is empty', async () => {
    vi.mocked(PracticeApi.listBooks).mockResolvedValue({
      books: [makeBookDetail(3, { inLibrary: false })],
    });
    const host = await mountHub();
    const section = continueCard(host);
    expect(PracticeApi.getBook).not.toHaveBeenCalled();
    expect(text(section)).toContain(EN.hub.continue.empty);
    button(section, EN.hub.continue.choose).click();
    expect(mounted?.push).toHaveBeenCalledWith('/practice/books');
  });

  it('explains a refused start inline and can retry with mastered words', async () => {
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book: bookAfterChapterOne() });
    vi.mocked(PracticeApi.startSession).mockRejectedValueOnce(
      new ApiError('全部已掌握', 409, 'all_mastered'),
    );
    const host = await mountHub();
    button(continueCard(host), 'Continue Chapter 2').click();
    await settle();
    const notice = continueCard(host).querySelector('[role="alert"]');
    expect(text(notice)).toContain('“Chapter 2” could not be started.');
    expect(text(notice)).toContain(EN.apiErrors.all_mastered);
    expect(mounted?.push).not.toHaveBeenCalled();
    button(continueCard(host), 'Include mastered words').click();
    await settle();
    expect(PracticeApi.startSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ chapterId: 102, includeMastered: true }),
    );
    expect(mounted?.push).toHaveBeenCalledWith('/practice/session/words?session=77');
  });

  it('says so when every word of the book is mastered, and offers no start', async () => {
    const book = studiedBook();
    book.chapters = book.chapters.map((chapter) => ({ ...chapter, masteredWords: 50 }));
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book });
    const host = await mountHub();
    const section = continueCard(host);
    expect(text(section.querySelector('.hub-continue__next'))).toBe(EN.hub.continue.allMastered);
    expect([...section.querySelectorAll('button')].map(text)).toEqual([EN.hub.continue.openBook]);
  });

  it('opens the word book', async () => {
    const host = await mountHub();
    button(continueCard(host), EN.hub.continue.openBook).click();
    expect(mounted?.push).toHaveBeenCalledWith('/practice/books/1');
  });

  it('shows a failed load with retry and leaves the other cards alone', async () => {
    vi.mocked(PracticeApi.listBooks).mockRejectedValueOnce(new ApiError('', 0, 'network'));
    const host = await mountHub();
    const section = continueCard(host);
    expect(text(section.querySelector('[role="alert"]'))).toContain(EN.apiErrors.network);
    expect(section.querySelector('h3')).toBeNull();
    expect(todayCard(host).querySelector('[data-figure="words"]')).not.toBeNull();
    expect(card(host, EN.hub.recent.title).querySelectorAll('.hub-session')).toHaveLength(1);
    button(section, EN.common.actions.retry).click();
    await settle();
    expect(text(continueCard(host).querySelector('h3'))).toBe('IELTS vocabulary');
  });
});

describe('today card', () => {
  it("shows today's figures and the words of the week as a trend line", async () => {
    const host = await mountHub();
    const section = todayCard(host);
    const figure = (key: string): string =>
      text(section.querySelector(`[data-figure="${key}"] dd`));
    expect([figure('words'), figure('newWords'), figure('minutes'), figure('streak')]).toEqual([
      '12',
      '3',
      '25',
      '4',
    ]);
    const svg = section.querySelector('svg[role="img"]');
    const title = svg?.querySelector('title');
    expect(svg?.getAttribute('aria-labelledby')).toBe(title?.id);
    expect(text(title)).toMatch(/^Words per day, .+: 0, 0, 40, 0, 0, 0, 12$/);
    expect(text(section.querySelector('figcaption'))).toMatch(/^Words per day, Nov 22.+28$/);
    button(section, EN.hub.today.openStats).click();
    expect(mounted?.push).toHaveBeenCalledWith('/practice/stats');
  });
});

describe('entry grid', () => {
  it('links every practice area with the counts of the shared statistics', async () => {
    const host = await mountHub();
    const links = [...entryCard(host).querySelectorAll('.hub-tile__link')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/practice/books',
      '/practice/mistakes',
      '/practice/favorites',
      '/practice/mastery',
      '/practice/listening',
      '/practice/drills',
      '/practice/typing',
      '/practice/plan',
      '/practice/vocab-test',
      '/practice/stories',
      '/practice/stats',
      '/vocabulary',
    ]);
    expect(text(links[0]?.querySelector('.hub-tile__label'))).toBe(EN.common.sections.books);
    expect(text(links[11]?.querySelector('.hub-tile__label'))).toBe(EN.common.sections.vocabulary);
    const counts = (key: string): string[] =>
      [...(tileOf(host, key)?.querySelectorAll('.hub-tile__count > span') ?? [])].map(text);
    expect([counts('mistakes'), counts('favorites'), counts('mastery'), counts('books')]).toEqual([
      ['23 words'],
      ['15 words'],
      ['Long-term: 40', 'Short-term: 12'],
      [],
    ]);
    const sentences = tileOf(host, 'mistakes')?.querySelector<HTMLAnchorElement>(
      '.hub-tile__extra',
    );
    expect(text(sentences)).toBe('Sentence mistakes: 4');
    expect(sentences?.getAttribute('href')).toBe('/practice/mistakes?tab=sentences');
    expect(PracticeApi.getStats).toHaveBeenCalledTimes(1);
  });

  it('picks the plural case from the number behind a formatted count', async () => {
    const stats = overview();
    stats.counts = { ...stats.counts, errors: 1, favorites: 1234 };
    vi.mocked(PracticeApi.getStats).mockResolvedValue(stats);
    const host = await mountHub();
    expect(text(tileOf(host, 'mistakes')?.querySelector('.hub-tile__count > span'))).toBe('1 word');
    expect(text(tileOf(host, 'favorites')?.querySelector('.hub-tile__count > span'))).toBe(
      '1,234 words',
    );
  });

  it('navigates from a tile and from the sentence-mistakes link', async () => {
    const host = await mountHub();
    tileOf(host, 'mistakes')?.querySelector<HTMLAnchorElement>('.hub-tile__extra')?.click();
    expect(mounted?.push).toHaveBeenLastCalledWith('/practice/mistakes?tab=sentences');
    tileOf(host, 'vocabTest')?.querySelector<HTMLAnchorElement>('.hub-tile__link')?.click();
    expect(mounted?.push).toHaveBeenLastCalledWith('/practice/vocab-test');
  });

  it('keeps the tiles without numbers when the statistics fail, and retry brings both back', async () => {
    vi.mocked(PracticeApi.getStats).mockRejectedValueOnce(new ApiError('', 0, 'network'));
    const host = await mountHub();
    const today = todayCard(host);
    expect(text(today.querySelector('[role="alert"]'))).toContain(EN.apiErrors.network);
    expect(entryCard(host).querySelectorAll('.hub-tile__link')).toHaveLength(12);
    expect(entryCard(host).querySelector('.hub-tile__count')).toBeNull();
    expect(text(tileOf(host, 'mistakes')?.querySelector('.hub-tile__extra'))).toBe(
      EN.hub.entries.sentences,
    );
    expect(text(continueCard(host).querySelector('h3'))).toBe('IELTS vocabulary');
    button(today, EN.common.actions.retry).click();
    await settle();
    expect(PracticeApi.getStats).toHaveBeenCalledTimes(2);
    expect(todayCard(host).querySelector('[data-figure="streak"]')).not.toBeNull();
    expect(text(tileOf(host, 'favorites')?.querySelector('.hub-tile__count'))).toBe('15 words');
  });
});

describe('languages', () => {
  it('renders in Chinese and German without missing messages', async () => {
    const zh = await mountHub('zh-CN');
    for (const words of [
      '继续学习',
      '继续：第 1 章',
      '今日计划',
      '全部练习',
      '错句：4',
      '最近练习',
    ]) {
      expect(text(zh)).toContain(words);
    }
    mounted?.unmount();
    const de = await mountHub('de-DE');
    for (const words of ['Weiterlernen', 'Plan für heute', 'Alle Übungen', 'Letzte Übungen']) {
      expect(text(de)).toContain(words);
    }
  });
});
