import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import messages from 'src/i18n';
import type { PracticeSession, StatsOverview } from 'src/models/practice';
import type { PlanRange, PlanTask } from 'src/models/practice-plan';
import PracticeHubView from 'src/pages/practice-page/views/PracticeHubView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { addDays, toLocalDate } from 'src/utils/practice-dates';
import { makeBookDetail, makeSession, makeWordSessionState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
vi.mock('src/components/practice/PracticeReviewCard.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    __esModule: true,
    default: defineComponent({ render: () => h('section', { class: 'stub-review-card' }) }),
  };
});

const EN = messages['en-US'].practice;
const TODAY = toLocalDate();
const ENDED = '2026-11-27T09:00:00.000Z';

let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

function planTask(overrides: Partial<PlanTask>): PlanTask {
  return {
    id: 1,
    title: 'Task',
    taskType: 'custom',
    startDate: TODAY,
    repeatRule: 'once',
    resource: {},
    note: '',
    isTemplate: false,
    ...overrides,
  };
}

/** A vocabulary task for chapters 1–2, a daily review (already ticked off) and a custom task. */
function planOfToday(): PlanRange {
  return {
    tasks: [
      planTask({
        id: 1,
        title: 'Chapters of the day',
        taskType: 'vocabulary',
        resource: { bookId: 1, chapterPositions: [1, 2] },
      }),
      planTask({
        id: 2,
        title: 'Daily review',
        taskType: 'review',
        repeatRule: 'daily',
        startDate: addDays(TODAY, -3),
      }),
      planTask({ id: 3, title: 'Read a chapter', taskType: 'custom' }),
    ],
    completions: [{ taskId: 2, date: TODAY }],
    doneHints: [],
  };
}

function recentSessions(): PracticeSession[] {
  return [
    makeSession({ id: 7, mode: 'recall', correctItems: 6, wrongItems: 2 }),
    makeSession({ id: 8, kind: 'review', title: '', isCompleted: true, endedAt: ENDED }),
    makeSession({
      id: 9,
      kind: 'listening',
      mode: 'marking',
      title: '',
      material: { id: 3, title: 'The Hobbit, chapter 1' },
      isCompleted: true,
      endedAt: ENDED,
    }),
    makeSession({ id: 10, kind: 'typing', mode: 'game', title: '', endedAt: ENDED }),
  ];
}

/** Chapter sessions `usePlanTaskStart` reads: chapter 1 was completed today. */
const chapterSessions = (): PracticeSession[] => [
  makeSession({ id: 31, isCompleted: true, localDate: TODAY, endedAt: ENDED }),
];

const emptyStats = (): StatsOverview => ({
  today: {
    date: TODAY,
    words: 0,
    newWords: 0,
    attempts: 0,
    correct: 0,
    activeMs: 0,
    sessions: 0,
  },
  totals: { words: 0, activeMs: 0, sessions: 0, activeDays: 0 },
  streakDays: 0,
  daily: [],
  byKind: [],
  counts: {
    errors: 0,
    sentenceErrors: 0,
    favorites: 0,
    mastered: 0,
    familiar: 0,
    inReview: 0,
    dueNow: 0,
  },
});

beforeEach(() => {
  vi.resetAllMocks();
  const book = makeBookDetail(3, { lastStudiedAt: ENDED, lastChapterId: 101 });
  vi.mocked(PracticeApi.listBooks).mockResolvedValue({ books: [book] });
  vi.mocked(PracticeApi.getBook).mockResolvedValue({ book });
  vi.mocked(PracticeApi.getStats).mockResolvedValue(emptyStats());
  vi.mocked(PracticeApi.listSessions).mockImplementation((query = {}) =>
    Promise.resolve({
      sessions: query.kind === 'chapter' ? chapterSessions() : recentSessions(),
    }),
  );
  vi.mocked(PracticeApi.startSession).mockResolvedValue(
    makeWordSessionState(3, { session: makeSession({ id: 77 }) }),
  );
  // A review task starts with the review card's size rule (plan-ui reads the summary first).
  vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue({
    inReview: 30,
    dueNow: 12,
    reviewedToday: 0,
    remainingToday: 100,
  });
  vi.mocked(PracticePlanApi.getPlanRange).mockImplementation(() => Promise.resolve(planOfToday()));
  vi.mocked(PracticePlanApi.setCompletion).mockImplementation((taskId, date, completed) =>
    Promise.resolve({ completion: completed ? { taskId, date } : null }),
  );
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

async function mountHub(): Promise<HTMLElement> {
  mounted = mountPractice(PracticeHubView, { route: { path: '/practice' } });
  await settle();
  return mounted.host;
}

const text = (node: Element | null | undefined): string =>
  node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

function card(host: HTMLElement, title: string): HTMLElement {
  const heading = [...host.querySelectorAll('h2')].find((node) => text(node) === title);
  const section = heading?.closest('section');
  if (!section) throw new Error(`No card titled "${title}"`);
  return section;
}

function button(root: Element, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(
    (node) => text(node) === label || node.getAttribute('aria-label') === label,
  );
  if (!found) throw new Error(`No button "${label}"`);
  return found;
}

const planCard = (host: HTMLElement): HTMLElement => card(host, EN.hub.plan.title);
const recentCard = (host: HTMLElement): HTMLElement => card(host, EN.hub.recent.title);

function taskRow(host: HTMLElement, title: string): HTMLElement {
  const row = [...planCard(host).querySelectorAll<HTMLElement>('.hub-task')].find(
    (node) => text(node.querySelector('.hub-task__title')) === title,
  );
  if (!row) throw new Error(`No task "${title}"`);
  return row;
}

const checkbox = (row: HTMLElement): HTMLInputElement | null =>
  row.querySelector<HTMLInputElement>('input[type="checkbox"]');
const progressText = (host: HTMLElement): string =>
  text(planCard(host).querySelector('.hub-plan__progress'));

describe("today's plan card", () => {
  it('lists the tasks of today with their check-ins and what they link to', async () => {
    const host = await mountHub();
    const titles = [...planCard(host).querySelectorAll('.hub-task__title')].map(text);
    expect(titles).toEqual(['Chapters of the day', 'Daily review', 'Read a chapter']);
    expect(progressText(host)).toBe('1 / 3 done');
    const vocabulary = taskRow(host, 'Chapters of the day');
    expect(text(vocabulary.querySelector('.hub-task__detail'))).toBe(
      'Vocabulary · IELTS vocabulary · Chapters 1–2',
    );
    expect(checkbox(vocabulary)?.checked).toBe(false);
    expect(checkbox(taskRow(host, 'Daily review'))?.checked).toBe(true);
    expect(taskRow(host, 'Read a chapter').querySelector('button')).toBeNull();
    button(planCard(host), EN.hub.plan.open).click();
    expect(mounted?.push).toHaveBeenCalledWith('/practice/plan');
  });

  it('ticks a task off at once and keeps it when the server agrees', async () => {
    const host = await mountHub();
    checkbox(taskRow(host, 'Chapters of the day'))?.click();
    await settle();
    expect(PracticePlanApi.setCompletion).toHaveBeenCalledWith(1, TODAY, true);
    expect(checkbox(taskRow(host, 'Chapters of the day'))?.checked).toBe(true);
    expect(progressText(host)).toBe('2 / 3 done');
    checkbox(taskRow(host, 'Daily review'))?.click();
    await settle();
    expect(PracticePlanApi.setCompletion).toHaveBeenLastCalledWith(2, TODAY, false);
    expect(progressText(host)).toBe('1 / 3 done');
  });

  it('takes a check-in back and says why when the server refuses it', async () => {
    vi.mocked(PracticePlanApi.setCompletion).mockRejectedValueOnce(new ApiError('', 0, 'network'));
    const host = await mountHub();
    checkbox(taskRow(host, 'Chapters of the day'))?.click();
    await settle();
    const row = taskRow(host, 'Chapters of the day');
    expect(checkbox(row)?.checked).toBe(false);
    expect(progressText(host)).toBe('1 / 3 done');
    expect(text(row.querySelector('[role="alert"]'))).toBe(EN.apiErrors.network);
  });

  it('starts a review task', async () => {
    const host = await mountHub();
    button(taskRow(host, 'Daily review'), EN.common.actions.start).click();
    await settle();
    expect(PracticeApi.startSession).toHaveBeenCalledWith({
      kind: 'review',
      limit: 12,
      mode: 'dictation',
      localDate: TODAY,
      shuffle: false,
      dailyLimit: 100,
    });
    expect(mounted?.push).toHaveBeenCalledWith('/practice/session/words?session=77');
  });

  it('starts the first chapter of a vocabulary task not practised today', async () => {
    const host = await mountHub();
    button(taskRow(host, 'Chapters of the day'), EN.common.actions.start).click();
    await settle();
    expect(PracticeApi.listSessions).toHaveBeenCalledWith({ kind: 'chapter', limit: 100 });
    expect(PracticeApi.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'chapter', bookId: 1, chapterId: 102 }),
    );
    expect(mounted?.push).toHaveBeenCalledWith('/practice/session/words?session=77');
  });

  it('shows a refused start on the task itself', async () => {
    vi.mocked(PracticeApi.startSession).mockRejectedValueOnce(
      new ApiError('', 409, 'review_limit_reached'),
    );
    const host = await mountHub();
    button(taskRow(host, 'Daily review'), EN.common.actions.start).click();
    await settle();
    expect(text(taskRow(host, 'Daily review').querySelector('[role="alert"]'))).toBe(
      EN.apiErrors.review_limit_reached,
    );
    expect(mounted?.push).not.toHaveBeenCalled();
  });

  it('invites to plan when nothing is planned for today', async () => {
    vi.mocked(PracticePlanApi.getPlanRange).mockResolvedValue({
      tasks: [],
      completions: [],
      doneHints: [],
    });
    const host = await mountHub();
    const section = planCard(host);
    expect(text(section)).toContain(EN.hub.plan.empty);
    expect(section.querySelector('.hub-plan__progress')).toBeNull();
    // The names of books and materials are only needed for tasks.
    expect(PracticeListeningApi.listMaterials).not.toHaveBeenCalled();
    button(section, EN.hub.plan.create).click();
    expect(mounted?.push).toHaveBeenCalledWith('/practice/plan');
  });

  it('follows the calendar day of a hub left open past midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2026, 10, 27, 23, 58));
      const daily = planTask({
        id: 4,
        title: 'Every day',
        repeatRule: 'daily',
        startDate: '2026-11-01',
      });
      vi.mocked(PracticePlanApi.getPlanRange).mockResolvedValue({
        tasks: [daily],
        completions: [],
        doneHints: [],
      });
      const host = await mountHub();
      expect(PracticePlanApi.getPlanRange).toHaveBeenLastCalledWith('2026-11-27', '2026-11-27');

      // Back to the window the next morning: the card loads the new day.
      vi.setSystemTime(new Date(2026, 10, 28, 8, 0));
      window.dispatchEvent(new Event('focus'));
      await settle();
      expect(PracticePlanApi.getPlanRange).toHaveBeenLastCalledWith('2026-11-28', '2026-11-28');

      // A tick on a card that still shows yesterday is not stored for yesterday.
      vi.setSystemTime(new Date(2026, 10, 29, 8, 0));
      checkbox(taskRow(host, 'Every day'))?.click();
      await settle();
      expect(PracticePlanApi.setCompletion).not.toHaveBeenCalled();
      expect(PracticePlanApi.getPlanRange).toHaveBeenLastCalledWith('2026-11-29', '2026-11-29');

      checkbox(taskRow(host, 'Every day'))?.click();
      await settle();
      expect(PracticePlanApi.setCompletion).toHaveBeenCalledWith(4, '2026-11-29', true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows a failed plan with retry and leaves the other cards alone', async () => {
    vi.mocked(PracticePlanApi.getPlanRange).mockRejectedValueOnce(
      new ApiError('', 500, 'internal_error'),
    );
    const host = await mountHub();
    expect(text(planCard(host).querySelector('[role="alert"]'))).toContain(
      EN.apiErrors.internal_error,
    );
    expect(planCard(host).querySelector('.hub-task')).toBeNull();
    expect(recentCard(host).querySelectorAll('.hub-session')).toHaveLength(4);
    button(planCard(host), EN.common.actions.retry).click();
    await settle();
    expect(planCard(host).querySelectorAll('.hub-task')).toHaveLength(3);
  });
});

describe('recent sessions card', () => {
  const row = (host: HTMLElement, id: number): Element | null =>
    recentCard(host).querySelector(`[data-session="${id}"]`);
  const part = (host: HTMLElement, id: number, name: string): string =>
    text(row(host, id)?.querySelector(`.hub-session__${name}`));

  it('lists the newest sessions with mode, day and accuracy', async () => {
    const host = await mountHub();
    expect(PracticeApi.listSessions).toHaveBeenCalledWith({ limit: 8 });
    expect([7, 8, 9, 10].map((id) => part(host, id, 'title'))).toEqual([
      'IELTS vocabulary · Chapter 1',
      'Review',
      'The Hobbit, chapter 1',
      'Typing practice',
    ]);
    // Accuracy only once something was answered (6 right, 2 wrong in session 7).
    expect([7, 8, 9, 10].map((id) => part(host, id, 'details'))).toEqual([
      'Recall spelling · Fri, Nov 27 · Accuracy 75%',
      'Dictation · Fri, Nov 27',
      'Intensive listening · Fri, Nov 27',
      'Fri, Nov 27',
    ]);
  });

  it('continues only an unfinished word session', async () => {
    const host = await mountHub();
    expect(recentCard(host).querySelectorAll('button')).toHaveLength(1);
    const resume = button(recentCard(host), 'Continue “IELTS vocabulary · Chapter 1”');
    expect(text(resume)).toBe(EN.common.actions.continue);
    resume.click();
    expect(mounted?.push).toHaveBeenCalledWith('/practice/session/words?session=7');
  });

  it('says so when there are no sessions yet', async () => {
    vi.mocked(PracticeApi.listSessions).mockResolvedValue({ sessions: [] });
    const host = await mountHub();
    expect(text(recentCard(host))).toContain(EN.hub.recent.empty);
  });

  it('shows a failed list with retry', async () => {
    vi.mocked(PracticeApi.listSessions).mockRejectedValueOnce(new ApiError('', 0, 'network'));
    const host = await mountHub();
    expect(text(recentCard(host).querySelector('[role="alert"]'))).toContain(EN.apiErrors.network);
    expect(text(recentCard(host))).not.toContain(EN.hub.recent.empty);
    expect(planCard(host).querySelectorAll('.hub-task')).toHaveLength(3);
    button(recentCard(host), EN.common.actions.retry).click();
    await settle();
    expect(recentCard(host).querySelectorAll('.hub-session')).toHaveLength(4);
  });
});
