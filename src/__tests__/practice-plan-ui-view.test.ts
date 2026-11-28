import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import ConfirmDialog from 'primevue/confirmdialog';
import type { ListeningMaterialSummary } from 'src/models/practice-listening';
import type { PlanGenerateResult, PlanRange, PlanTask } from 'src/models/practice-plan';
import PracticePlanView from 'src/pages/practice-page/views/PracticePlanView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { makeBookDetail, makeSession, makeWordSessionState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const { toastAdd } = vi.hoisted(() => ({ toastAdd: vi.fn() }));
vi.mock('src/composables/useToastHistory', () => ({
  useToastWithHistory: () => ({ add: toastAdd }),
}));

vi.mock('src/components/practice/PracticeChapterPicker.vue', async () => {
  const vue = await import('vue');
  return {
    default: vue.defineComponent({
      name: 'ChapterPickerStub',
      props: {
        bookId: { type: Number, default: undefined },
        chapters: { type: Array, default: () => [] },
      },
      setup: (props) => () => vue.h('div', { class: 'chapter-picker-stub' }, String(props.bookId)),
    }),
  };
});
vi.mock('src/components/practice/PracticeMaterialPicker.vue', async () => {
  const vue = await import('vue');
  return {
    default: vue.defineComponent({
      name: 'MaterialPickerStub',
      setup: () => () => vue.h('div', { class: 'material-picker-stub' }),
    }),
  };
});

const TODAY = '2026-11-28';
const PLAN_ID = '0f0e0d0c-0b0a-4908-8706-050403020100';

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

const vocabulary = planTask({
  id: 1,
  title: 'IELTS chapters',
  taskType: 'vocabulary',
  resource: { bookId: 1, chapterPositions: [1, 2] },
  note: 'Spell carefully',
  planId: PLAN_ID,
});
const review = planTask({
  id: 2,
  title: 'Daily review',
  taskType: 'review',
  repeatRule: 'daily',
  startDate: '2026-11-20',
});
const listening = planTask({
  id: 3,
  title: 'Listen',
  taskType: 'listening',
  resource: { materialId: 5 },
});
const typing = planTask({
  id: 4,
  title: 'Type',
  taskType: 'typing',
  repeatRule: 'daily',
  endDate: '2026-11-30',
});
const custom = planTask({ id: 5, title: 'Read a novel', taskType: 'custom' });
const template = planTask({
  id: 9,
  title: 'Weekly typing',
  taskType: 'typing',
  isTemplate: true,
  startDate: '2026-11-01',
});
const material: ListeningMaterialSummary = {
  id: 5,
  sourceType: 'custom',
  title: 'Morning news',
  sentenceCount: 10,
  wordCount: 120,
  createdAt: '2026-11-01T00:00:00.000Z',
  progress: { rated: 0, understood: 0, fuzzy: 0, lost: 0, dictated: 0 },
};

function planRange(overrides: Partial<PlanRange> = {}): PlanRange {
  return {
    tasks: [vocabulary, review, listening, typing, custom],
    completions: [{ taskId: 2, date: '2026-11-27' }],
    doneHints: [{ taskId: 1, date: TODAY }],
    ...overrides,
  };
}

const PlanHost = defineComponent({
  name: 'PlanTestHost',
  setup: () => () => [h(PracticePlanView), h(ConfirmDialog, { group: 'practice' })],
});

let mounted: MountedPractice | undefined;
let warn: ReturnType<typeof vi.spyOn>;

async function settle(): Promise<void> {
  await flushPromises();
  await nextTick();
  await flushPromises();
}

async function mountView(): Promise<MountedPractice> {
  mounted = mountPractice(PlanHost);
  await settle();
  return mounted;
}

const host = (): HTMLElement => mounted?.host ?? document.body;
const rows = (): HTMLElement[] => [...host().querySelectorAll<HTMLElement>('.plan-task')];
const rowOf = (title: string): HTMLElement => {
  const row = rows().find((entry) =>
    entry.querySelector('.plan-task__title')?.textContent?.includes(title),
  );
  if (!row) throw new Error(`No row "${title}"`);
  return row;
};
const dayButton = (date: string): HTMLButtonElement => {
  const button = host().querySelector<HTMLButtonElement>(`[data-date="${date}"]`);
  if (!button) throw new Error(`No day ${date}`);
  return button;
};
const buttonByText = (root: ParentNode, text: string): HTMLButtonElement => {
  const button = [...root.querySelectorAll<HTMLButtonElement>('button')].find((entry) =>
    entry.textContent?.includes(text),
  );
  if (!button) throw new Error(`No button "${text}"`);
  return button;
};
const buttonByLabel = (root: ParentNode, label: string): HTMLButtonElement => {
  const button = root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!button) throw new Error(`No button labelled "${label}"`);
  return button;
};

async function chooseFromMenu(row: HTMLElement, label: string): Promise<void> {
  row.querySelector<HTMLButtonElement>('button[aria-haspopup="true"]')?.click();
  await settle();
  const item = [...document.body.querySelectorAll<HTMLElement>('.p-menu-item')].find(
    (entry) => entry.querySelector('.p-menu-item-label')?.textContent?.trim() === label,
  );
  if (!item) throw new Error(`No menu item "${label}"`);
  item.querySelector<HTMLElement>('.p-menu-item-content')?.click();
  await settle();
}

async function acceptConfirmation(): Promise<string> {
  const dialog = document.body.querySelector<HTMLElement>('.p-confirmdialog');
  const text = dialog?.textContent ?? '';
  dialog?.querySelector<HTMLButtonElement>('.p-confirmdialog-accept-button')?.click();
  await settle();
  return text;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 28, 12, 0, 0));
  warn = vi.spyOn(console, 'warn');
  vi.mocked(PracticePlanApi.getPlanRange).mockResolvedValue(planRange());
  vi.mocked(PracticePlanApi.listTemplates).mockResolvedValue({ tasks: [template] });
  vi.mocked(PracticeApi.listBooks).mockResolvedValue({ books: [makeBookDetail(3)] });
  vi.mocked(PracticeListeningApi.listMaterials).mockResolvedValue({ materials: [material] });
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('PracticePlanView', () => {
  it('loads the visible weeks and shows the tasks of today', async () => {
    await mountView();
    expect(PracticePlanApi.getPlanRange).toHaveBeenCalledWith('2026-10-26', '2026-12-06');
    expect(host().querySelector('.plan-calendar__title')?.textContent).toBe('November 2026');
    expect(host().querySelector('.plan-day__title')?.textContent).toBe(
      'Saturday, November 28, 2026',
    );
    expect(
      rows().map((row) => row.querySelector('.plan-task__title')?.textContent?.trim()),
    ).toEqual(['IELTS chapters', 'Daily review', 'Listen', 'Type', 'Read a novel']);
    const vocabularyRow = rowOf('IELTS chapters');
    expect(vocabularyRow.querySelector('.plan-task__meta')?.textContent).toBe(
      'Vocabulary · IELTS vocabulary · Chapters 1–2',
    );
    expect(vocabularyRow.textContent).toContain('Spell carefully');
    expect(vocabularyRow.textContent).toContain('All chapters were practiced that day');
    expect(vocabularyRow.textContent).toContain('Generated plan');
    expect(rowOf('Listen').querySelector('.plan-task__meta')?.textContent).toBe(
      'Intensive listening · Morning news',
    );
    expect(rowOf('Daily review').textContent).toContain('Every day');
    expect(rowOf('Type').textContent).toContain('Every day until Nov 30, 2026');
    expect(rowOf('Read a novel').textContent).not.toContain('Start');
    expect(host().querySelector('.plan-templates')?.textContent).toContain('Weekly typing');
    expect(warn.mock.calls.flat().join(' ')).not.toContain('[intlify]');
  });

  it('marks days with done / planned counts, today and the roving tab stop', async () => {
    await mountView();
    const yesterday = dayButton('2026-11-27');
    expect(yesterday.querySelector('.plan-calendar__badge')?.textContent?.trim()).toBe('1/1');
    expect(yesterday.querySelector('.plan-calendar__badge.is-complete')).not.toBeNull();
    const today = dayButton(TODAY);
    expect(today.querySelector('.plan-calendar__badge')?.textContent?.trim()).toBe('0/5');
    expect(today.getAttribute('aria-label')).toBe('Saturday, November 28, 2026, tasks: 5, done: 0');
    expect(today.getAttribute('aria-current')).toBe('date');
    expect(today.tabIndex).toBe(0);
    expect(dayButton('2026-11-29').tabIndex).toBe(-1);
    expect(dayButton('2026-10-26').classList.contains('is-outside')).toBe(true);
    expect(dayButton('2026-11-19').querySelector('.plan-calendar__badge')).toBeNull();
  });

  it('shows the loading state, then a failure with retry instead of an empty day', async () => {
    let fail: (reason: unknown) => void = () => undefined;
    vi.mocked(PracticePlanApi.getPlanRange).mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    await mountView();
    expect(host().querySelector('.plan-day .practice-async-state--loading')).not.toBeNull();
    fail(new ApiError('', 0, 'network'));
    await settle();
    const error = host().querySelector('.plan-day .practice-async-state--error');
    expect(error?.textContent).toContain('Cannot reach the server');
    expect(host().textContent).not.toContain('No tasks on this day.');
    expect(host().querySelector('.plan-calendar__badge')).toBeNull();
    buttonByText(error as HTMLElement, 'Retry').click();
    await settle();
    expect(PracticePlanApi.getPlanRange).toHaveBeenCalledTimes(2);
    expect(rows()).toHaveLength(5);
  });

  it('says so when the selected day has no tasks', async () => {
    vi.mocked(PracticePlanApi.getPlanRange).mockResolvedValue(
      planRange({ tasks: [], completions: [], doneHints: [] }),
    );
    await mountView();
    expect(host().querySelector('.plan-day')?.textContent).toContain('No tasks on this day.');
  });

  it('switches months and returns to today', async () => {
    await mountView();
    buttonByLabel(host(), 'Next month').click();
    await settle();
    expect(PracticePlanApi.getPlanRange).toHaveBeenLastCalledWith('2026-11-30', '2027-01-03');
    expect(host().querySelector('.plan-calendar__title')?.textContent).toBe('December 2026');
    expect(dayButton('2026-12-01').tabIndex).toBe(0);
    expect(host().querySelector('.plan-day__title')?.textContent).toBe('Tuesday, December 1, 2026');
    buttonByText(host(), 'Back to today').click();
    await settle();
    expect(PracticePlanApi.getPlanRange).toHaveBeenLastCalledWith('2026-10-26', '2026-12-06');
    expect(dayButton(TODAY).tabIndex).toBe(0);
  });

  it('shows the target month of Page Up / Down also from the edges of a month', async () => {
    await mountView();
    const key = (date: string, value: string): void => {
      dayButton(date).dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true }));
    };
    const title = (): string | null | undefined =>
      host().querySelector('.plan-calendar__title')?.textContent;
    dayButton('2026-11-03').click();
    await settle();
    // 3 December is a trailing day of the November grid: the calendar still shows December.
    key('2026-11-03', 'PageDown');
    await settle();
    expect(title()).toBe('December 2026');
    expect(PracticePlanApi.getPlanRange).toHaveBeenLastCalledWith('2026-11-30', '2027-01-03');
    expect(document.activeElement).toBe(dayButton('2026-12-03'));
    // 30 November leads the December grid: Page Up from 30 December shows November.
    dayButton('2026-12-30').click();
    await settle();
    key('2026-12-30', 'PageUp');
    await settle();
    expect(title()).toBe('November 2026');
    expect(document.activeElement).toBe(dayButton('2026-11-30'));
    expect(host().querySelector('.plan-day__title')?.textContent).toBe('Monday, November 30, 2026');
  });

  it('follows the clock: after midnight and on a return to the page, today moves on', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(2026, 10, 28, 23, 59, 30));
    await mountView();
    expect(dayButton(TODAY).getAttribute('aria-current')).toBe('date');

    vi.advanceTimersByTime(60_000);
    await settle();
    expect(dayButton(TODAY).hasAttribute('aria-current')).toBe(false);
    expect(dayButton('2026-11-29').getAttribute('aria-current')).toBe('date');
    expect(dayButton('2026-11-29').tabIndex).toBe(0);
    expect(host().querySelector('.plan-day__title')?.textContent).toBe('Sunday, November 29, 2026');
    expect(host().querySelector('.plan-day')?.textContent).toContain('Today');

    // Timers sleep in a hidden tab: coming back reads the clock again.
    vi.setSystemTime(new Date(2026, 11, 1, 8, 0, 0));
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(host().querySelector('.plan-calendar__title')?.textContent).toBe('December 2026');
    expect(dayButton('2026-12-01').getAttribute('aria-current')).toBe('date');
    expect(dayButton('2026-12-01').tabIndex).toBe(0);
    expect(PracticePlanApi.getPlanRange).toHaveBeenLastCalledWith('2026-11-30', '2027-01-03');
  });

  it('moves the selection with the keyboard, switching the month when needed', async () => {
    await mountView();
    const key = (target: HTMLElement, value: string): void => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true }));
    };
    dayButton(TODAY).focus();
    key(dayButton(TODAY), 'ArrowRight');
    await settle();
    expect(dayButton('2026-11-29').tabIndex).toBe(0);
    expect(document.activeElement).toBe(dayButton('2026-11-29'));
    expect(PracticePlanApi.getPlanRange).toHaveBeenCalledTimes(1);
    key(dayButton('2026-11-29'), 'PageDown');
    await settle();
    expect(host().querySelector('.plan-calendar__title')?.textContent).toBe('December 2026');
    expect(PracticePlanApi.getPlanRange).toHaveBeenLastCalledWith('2026-11-30', '2027-01-03');
    expect(document.activeElement).toBe(dayButton('2026-12-29'));
  });

  it('ticks a task off for the selected day and updates the calendar', async () => {
    vi.mocked(PracticePlanApi.setCompletion).mockResolvedValue({
      completion: { taskId: 2, date: TODAY },
    });
    await mountView();
    rowOf('Daily review').querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();
    await settle();
    expect(PracticePlanApi.setCompletion).toHaveBeenCalledWith(2, TODAY, true);
    expect(rowOf('Daily review').classList.contains('is-done')).toBe(true);
    expect(dayButton(TODAY).querySelector('.plan-calendar__badge')?.textContent?.trim()).toBe(
      '1/5',
    );
    vi.mocked(PracticePlanApi.setCompletion).mockResolvedValue({ completion: null });
    rowOf('Daily review').querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();
    await settle();
    expect(PracticePlanApi.setCompletion).toHaveBeenLastCalledWith(2, TODAY, false);
    expect(dayButton(TODAY).querySelector('.plan-calendar__badge')?.textContent?.trim()).toBe(
      '0/5',
    );
  });

  it('takes a check-in back and explains why when it cannot be stored', async () => {
    vi.mocked(PracticePlanApi.setCompletion).mockRejectedValue(new ApiError('', 0, 'network'));
    await mountView();
    const checkbox = (): HTMLInputElement | null =>
      rowOf('Listen').querySelector<HTMLInputElement>('input[type="checkbox"]');
    checkbox()?.click();
    await settle();
    expect(PracticePlanApi.setCompletion).toHaveBeenCalledWith(3, TODAY, true);
    expect(rowOf('Listen').classList.contains('is-done')).toBe(false);
    expect(checkbox()?.checked).toBe(false);
    expect(rowOf('Listen').querySelector('[role="alert"]')?.textContent).toContain(
      'Cannot reach the server',
    );
    expect(dayButton(TODAY).querySelector('.plan-calendar__badge')?.textContent?.trim()).toBe(
      '0/5',
    );
  });

  it('starts a vocabulary task with the first listed chapter not practised today', async () => {
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book: makeBookDetail(3) });
    vi.mocked(PracticeApi.listSessions).mockResolvedValue({
      sessions: [makeSession({ isCompleted: true, localDate: TODAY })],
    });
    vi.mocked(PracticeApi.startSession).mockResolvedValue(makeWordSessionState());
    const { push } = await mountView();
    buttonByText(rowOf('IELTS chapters'), 'Start').click();
    await settle();
    expect(PracticeApi.getBook).toHaveBeenCalledWith(1);
    expect(PracticeApi.listSessions).toHaveBeenCalledWith({ kind: 'chapter', limit: 100 });
    expect(PracticeApi.startSession).toHaveBeenCalledWith({
      kind: 'chapter',
      bookId: 1,
      chapterId: 102,
      mode: 'dictation',
      localDate: TODAY,
      shuffle: false,
      dailyLimit: 100,
    });
    expect(push).toHaveBeenLastCalledWith('/practice/session/words?session=1');
  });

  it('opens the unfinished session of a chapter instead of starting a new one', async () => {
    const book = makeBookDetail(3);
    book.chapters[0] = { ...book.chapters[0]!, unfinishedSessionId: 77 };
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book });
    vi.mocked(PracticePlanApi.getPlanRange).mockResolvedValue(
      planRange({
        tasks: [{ ...vocabulary, resource: { bookId: 1, chapterPositions: [1] } }],
      }),
    );
    const { push } = await mountView();
    buttonByText(rowOf('IELTS chapters'), 'Start').click();
    await settle();
    expect(PracticeApi.listSessions).not.toHaveBeenCalled();
    expect(PracticeApi.startSession).not.toHaveBeenCalled();
    expect(push).toHaveBeenLastCalledWith('/practice/session/words?session=77');
  });

  it('starts review, listening and typing tasks', async () => {
    vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue({
      inReview: 80,
      dueNow: 58,
      reviewedToday: 0,
      remainingToday: 100,
    });
    vi.mocked(PracticeApi.startSession).mockResolvedValue(
      makeWordSessionState(3, { session: makeSession({ id: 8, kind: 'review' }) }),
    );
    const { push } = await mountView();
    buttonByText(rowOf('Daily review'), 'Start').click();
    await settle();
    // The review card's size rule: every due word today's limit allows (here 58 of 58).
    expect(PracticeApi.getReviewSummary).toHaveBeenCalledWith({ dailyLimit: 100 });
    expect(PracticeApi.startSession).toHaveBeenCalledWith({
      kind: 'review',
      limit: 58,
      mode: 'dictation',
      localDate: TODAY,
      shuffle: false,
      dailyLimit: 100,
    });
    expect(push).toHaveBeenLastCalledWith('/practice/session/words?session=8');
    buttonByText(rowOf('Listen'), 'Start').click();
    await settle();
    expect(push).toHaveBeenLastCalledWith('/practice/session/listening?material=5&mode=marking');
    buttonByText(rowOf('Type'), 'Start').click();
    await settle();
    expect(push).toHaveBeenLastCalledWith('/practice/typing');
  });

  it('shows a failed start inline on the task', async () => {
    vi.mocked(PracticeApi.getReviewSummary).mockResolvedValue({
      inReview: 80,
      dueNow: 9,
      reviewedToday: 100,
      remainingToday: 0,
    });
    vi.mocked(PracticeApi.startSession).mockRejectedValue(
      new ApiError('', 409, 'review_limit_reached'),
    );
    await mountView();
    buttonByText(rowOf('Daily review'), 'Start').click();
    await settle();
    // Nothing the limit allows: the server is asked without a size and explains the refusal.
    expect(vi.mocked(PracticeApi.startSession).mock.calls[0]?.[0]).not.toHaveProperty('limit');
    expect(rowOf('Daily review').querySelector('[role="alert"]')?.textContent).toContain(
      'You have reached today’s review limit',
    );
  });

  it('deletes a task after confirmation and loads the plan again', async () => {
    vi.mocked(PracticePlanApi.deleteTask).mockResolvedValue(undefined);
    await mountView();
    await chooseFromMenu(rowOf('Read a novel'), 'Delete');
    expect(await acceptConfirmation()).toContain('Delete “Read a novel”?');
    expect(PracticePlanApi.deleteTask).toHaveBeenCalledWith(5);
    expect(PracticePlanApi.getPlanRange).toHaveBeenCalledTimes(2);
  });

  it('offers deleting the whole generated plan only on generated tasks', async () => {
    vi.mocked(PracticePlanApi.deleteGeneratedPlan).mockResolvedValue({ deleted: 3 });
    await mountView();
    rowOf('Read a novel').querySelector<HTMLButtonElement>('button[aria-haspopup="true"]')?.click();
    await settle();
    expect(document.body.querySelector('.p-menu')?.textContent).not.toContain(
      'Delete the whole plan',
    );
    await chooseFromMenu(rowOf('IELTS chapters'), 'Delete the whole plan');
    expect(await acceptConfirmation()).toContain('generated plan');
    expect(PracticePlanApi.deleteGeneratedPlan).toHaveBeenCalledWith(PLAN_ID);
    expect(PracticePlanApi.getPlanRange).toHaveBeenCalledTimes(2);
  });

  it('keeps a task as a common task', async () => {
    vi.mocked(PracticePlanApi.createTask).mockResolvedValue({ task: { ...vocabulary, id: 20 } });
    await mountView();
    await chooseFromMenu(rowOf('IELTS chapters'), 'Save as common task');
    expect(PracticePlanApi.createTask).toHaveBeenCalledWith({
      title: 'IELTS chapters',
      taskType: 'vocabulary',
      startDate: TODAY,
      repeatRule: 'once',
      resource: { bookId: 1, chapterPositions: [1, 2] },
      note: 'Spell carefully',
      isTemplate: true,
    });
    expect(PracticePlanApi.listTemplates).toHaveBeenCalledTimes(2);
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success', summary: 'Saved as a common task' }),
    );
  });

  it('opens the task dialog from a common task and deletes common tasks', async () => {
    vi.mocked(PracticePlanApi.deleteTask).mockResolvedValue(undefined);
    await mountView();
    const templates = host().querySelector<HTMLElement>('.plan-templates');
    buttonByText(templates as HTMLElement, 'Use').click();
    await settle();
    const dialog = document.body.querySelector<HTMLElement>('.p-dialog');
    expect(dialog?.textContent).toContain('New task from a common task');
    expect(dialog?.querySelector<HTMLInputElement>('input.p-inputtext')?.value).toBe(
      'Weekly typing',
    );
    buttonByLabel(templates as HTMLElement, 'Delete “Weekly typing”').click();
    await settle();
    expect(await acceptConfirmation()).toContain('Delete the common task “Weekly typing”?');
    expect(PracticePlanApi.deleteTask).toHaveBeenCalledWith(9);
    expect(PracticePlanApi.listTemplates).toHaveBeenCalledTimes(2);
  });

  it('generates a plan, reveals it and undoes it from the notice', async () => {
    const result: PlanGenerateResult = {
      planId: PLAN_ID,
      tasks: [
        { ...vocabulary, id: 30, startDate: '2026-11-30' },
        { ...vocabulary, id: 31, startDate: '2026-12-01' },
      ],
    };
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book: makeBookDetail(2) });
    vi.mocked(PracticePlanApi.generatePlan).mockResolvedValue(result);
    vi.mocked(PracticePlanApi.deleteGeneratedPlan).mockResolvedValue({ deleted: 2 });
    await mountView();
    buttonByText(host(), 'Generate a plan').click();
    await settle();
    const dialog = document.body.querySelector<HTMLElement>('.p-dialog') as HTMLElement;
    dialog.querySelector<HTMLElement>('.p-select')?.click();
    await settle();
    // PrimeVue's Select picks an option on mousedown.
    document.body
      .querySelector<HTMLElement>('.p-select-option')
      ?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await settle();
    expect(dialog.textContent).toContain('Days');
    buttonByText(dialog.querySelector('.p-dialog-footer') as HTMLElement, 'Generate').click();
    await settle();
    expect(PracticePlanApi.generatePlan).toHaveBeenCalledWith({
      bookId: 1,
      startDate: TODAY,
      chaptersPerDay: 1,
      title: 'Word book: IELTS vocabulary — daily chapters',
    });
    const notice = host().querySelector<HTMLElement>('.plan-notice');
    expect(notice?.textContent).toContain('Plan created for Nov 30, 2026 – Dec 1, 2026.');
    expect(dayButton('2026-11-30').tabIndex).toBe(0);
    buttonByText(notice as HTMLElement, 'Undo').click();
    await settle();
    expect(PracticePlanApi.deleteGeneratedPlan).toHaveBeenCalledWith(PLAN_ID);
    expect(host().querySelector('.plan-notice')).toBeNull();
    expect(PracticePlanApi.getPlanRange).toHaveBeenCalledTimes(3);
  });

  it('offers no undo for a plan that replaced an older one', async () => {
    const result: PlanGenerateResult = {
      planId: PLAN_ID,
      tasks: [{ ...vocabulary, id: 30, startDate: TODAY }],
    };
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book: makeBookDetail(2) });
    vi.mocked(PracticePlanApi.generatePlan)
      .mockRejectedValueOnce(new ApiError('', 409, 'plan_exists'))
      .mockResolvedValue(result);
    await mountView();
    buttonByText(host(), 'Generate a plan').click();
    await settle();
    const dialog = document.body.querySelector<HTMLElement>('.p-dialog') as HTMLElement;
    dialog.querySelector<HTMLElement>('.p-select')?.click();
    await settle();
    document.body
      .querySelector<HTMLElement>('.p-select-option')
      ?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await settle();
    buttonByText(dialog.querySelector('.p-dialog-footer') as HTMLElement, 'Generate').click();
    await settle();
    expect(await acceptConfirmation()).toContain('cannot be undone');
    expect(PracticePlanApi.generatePlan).toHaveBeenLastCalledWith(
      expect.objectContaining({ replace: true }),
    );
    const notice = host().querySelector<HTMLElement>('.plan-notice');
    expect(notice?.textContent).toContain('Plan created for Nov 28, 2026 – Nov 28, 2026.');
    expect(notice?.textContent).not.toContain('Undo');
    expect(notice?.querySelector('button[aria-label="Close"]')).not.toBeNull();
  });
});
