import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, type Component } from 'vue';
import ConfirmDialog from 'primevue/confirmdialog';
import type { WordBookChapter } from 'src/models/practice';
import type { PlanGenerateResult, PlanTask } from 'src/models/practice-plan';
import PlanGeneratorDialog from 'src/pages/practice-page/plan/PlanGeneratorDialog.vue';
import PlanTaskDialog from 'src/pages/practice-page/plan/PlanTaskDialog.vue';
import type { PlanTaskDraft } from 'src/pages/practice-page/plan/plan-view-types';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { makeBookDetail } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

vi.mock('src/components/practice/PracticeChapterPicker.vue', async () => {
  const vue = await import('vue');
  return {
    default: vue.defineComponent({
      name: 'ChapterPickerStub',
      props: {
        bookId: { type: Number, default: undefined },
        chapters: { type: Array, default: () => [] },
        multiple: Boolean,
      },
      emits: ['update:bookId', 'update:chapters'],
      setup:
        (props, { emit }) =>
        () =>
          vue.h('div', { class: 'chapter-picker-stub' }, [
            vue.h(
              'output',
              `${String(props.bookId)}|${JSON.stringify(props.chapters)}|${String(props.multiple)}`,
            ),
            vue.h(
              'button',
              {
                type: 'button',
                class: 'chapter-picker-stub__pick',
                onClick: () => {
                  emit('update:bookId', 4);
                  emit('update:chapters', [{ id: 401, position: 1 }]);
                },
              },
              'pick',
            ),
          ]),
    }),
  };
});
vi.mock('src/components/practice/PracticeMaterialPicker.vue', async () => {
  const vue = await import('vue');
  return {
    default: vue.defineComponent({
      name: 'MaterialPickerStub',
      props: { materialId: { type: Number, default: undefined } },
      emits: ['update:materialId'],
      setup:
        (props, { emit }) =>
        () =>
          vue.h(
            'button',
            {
              type: 'button',
              class: 'material-picker-stub',
              onClick: () => emit('update:materialId', 6),
            },
            `material ${String(props.materialId)}`,
          ),
    }),
  };
});

const TODAY = '2026-11-28';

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

let mounted: MountedPractice | undefined;
let warn: ReturnType<typeof vi.spyOn>;

async function settle(): Promise<void> {
  await flushPromises();
  await nextTick();
  await flushPromises();
}

/**
 * PrimeVue focuses the dialog (its close button) when the enter transition has ended, a few
 * animation frames after mounting; a focus test must not act before that, or its focus is taken.
 */
async function dialogEntered(dialog: HTMLElement): Promise<void> {
  await vi.waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
}

async function mountWithConfirm(
  component: Component,
  props: Record<string, unknown>,
): Promise<HTMLElement> {
  const Host = defineComponent({
    name: 'PlanDialogHost',
    setup: () => () => [h(component, props), h(ConfirmDialog, { group: 'practice' })],
  });
  mounted = mountPractice(Host);
  await settle();
  const dialog = document.body.querySelector<HTMLElement>('.p-dialog');
  if (!dialog) throw new Error('The dialog is not open');
  return dialog;
}

const footer = (dialog: HTMLElement): HTMLElement =>
  dialog.querySelector<HTMLElement>('.p-dialog-footer') ?? dialog;

function buttonByText(root: ParentNode, text: string): HTMLButtonElement {
  const button = [...root.querySelectorAll<HTMLButtonElement>('button')].find(
    (entry) => entry.textContent?.trim() === text,
  );
  if (!button) throw new Error(`No button "${text}"`);
  return button;
}

async function click(root: ParentNode, text: string): Promise<void> {
  buttonByText(root, text).click();
  await settle();
}

async function typeInto(element: HTMLInputElement | HTMLTextAreaElement | null, value: string) {
  if (!element) throw new Error('No field');
  element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}

/** Opens the n-th PrimeVue Select of the dialog and picks the option with this text. */
async function choose(dialog: HTMLElement, index: number, text: string): Promise<void> {
  dialog.querySelectorAll<HTMLElement>('.p-select')[index]?.click();
  await settle();
  const option = [...document.body.querySelectorAll<HTMLElement>('.p-select-option')].find(
    (entry) => entry.textContent?.trim() === text,
  );
  if (!option) throw new Error(`No option "${text}"`);
  option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  await settle();
}

const dateInputs = (dialog: HTMLElement): HTMLInputElement[] => [
  ...dialog.querySelectorAll<HTMLInputElement>('input[type="date"]'),
];

/** The text of the element(s) a control names in `aria-describedby`. */
function description(control: Element | null | undefined): string {
  const ids = control?.getAttribute('aria-describedby')?.split(' ') ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent?.trim() ?? '').join(' ');
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 28, 12, 0, 0));
  warn = vi.spyOn(console, 'warn');
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe('PlanTaskDialog', () => {
  const open = (draft: PlanTaskDraft) => {
    const onSaved = vi.fn();
    const onVisible = vi.fn();
    const dialog = mountWithConfirm(PlanTaskDialog, {
      visible: true,
      draft,
      onSaved,
      'onUpdate:visible': onVisible,
    });
    return { dialog, onSaved, onVisible };
  };

  it('validates the task name before anything is saved', async () => {
    const { dialog: opening } = open({ mode: 'add', date: TODAY });
    const dialog = await opening;
    expect(dialog.textContent).toContain('New task');
    await click(footer(dialog), 'Save');
    expect(dialog.textContent).toContain('Enter a task name.');
    expect(PracticePlanApi.createTask).not.toHaveBeenCalled();
    expect(warn.mock.calls.flat().join(' ')).not.toContain('[intlify]');
  });

  it('ties each error to its field and moves the focus to the first invalid one', async () => {
    const { dialog: opening } = open({ mode: 'add', date: TODAY });
    const dialog = await opening;
    const title = dialog.querySelector<HTMLInputElement>('input.p-inputtext');
    expect(title?.hasAttribute('aria-invalid')).toBe(false);
    await dialogEntered(dialog);
    await click(footer(dialog), 'Save');
    expect(title?.getAttribute('aria-invalid')).toBe('true');
    expect(description(title)).toBe('Enter a task name.');
    await vi.waitFor(() => expect(document.activeElement).toBe(title));

    await typeInto(title ?? null, 'Words');
    expect(title?.hasAttribute('aria-invalid')).toBe(false);
    expect(title?.hasAttribute('aria-describedby')).toBe(false);
    await click(dialog, 'Every day');
    const end = dateInputs(dialog)[1];
    expect(description(end)).toBe('Optional. Leave it empty to repeat without an end.');
    await typeInto(end ?? null, '2026-11-27');
    await typeInto(dialog.querySelector('textarea'), 'n'.repeat(301));
    await click(footer(dialog), 'Save');
    expect(end?.getAttribute('aria-invalid')).toBe('true');
    expect(description(end)).toBe('The end date cannot be before the start date.');
    expect(description(dialog.querySelector('textarea'))).toBe('Use at most 300 characters.');
    await vi.waitFor(() => expect(document.activeElement).toBe(end));
    expect(PracticePlanApi.createTask).not.toHaveBeenCalled();
  });

  it('creates a daily task with an end date, a type and a note', async () => {
    vi.mocked(PracticePlanApi.createTask).mockResolvedValue({ task: planTask({ id: 7 }) });
    const { dialog: opening, onSaved, onVisible } = open({ mode: 'add', date: TODAY });
    const dialog = await opening;
    await typeInto(dialog.querySelector<HTMLInputElement>('input.p-inputtext'), '  Review  ');
    await choose(dialog, 0, 'Review');
    await click(dialog, 'Every day');
    const [start, end] = dateInputs(dialog);
    await typeInto(start ?? null, '2026-12-01');
    await typeInto(end ?? null, '2026-12-10');
    await typeInto(dialog.querySelector('textarea'), 'After dinner');
    await click(footer(dialog), 'Save');
    expect(PracticePlanApi.createTask).toHaveBeenCalledWith({
      title: 'Review',
      taskType: 'review',
      startDate: '2026-12-01',
      endDate: '2026-12-10',
      repeatRule: 'daily',
      resource: {},
      note: 'After dinner',
      isTemplate: false,
    });
    expect(onSaved).toHaveBeenCalledWith('task');
    expect(onVisible).toHaveBeenCalledWith(false);
  });

  it('rejects an end date before the start date and an over-long note', async () => {
    const { dialog: opening } = open({ mode: 'add', date: TODAY });
    const dialog = await opening;
    await typeInto(dialog.querySelector<HTMLInputElement>('input.p-inputtext'), 'Words');
    await click(dialog, 'Every day');
    await typeInto(dateInputs(dialog)[1] ?? null, '2026-11-27');
    await typeInto(dialog.querySelector('textarea'), 'n'.repeat(301));
    await click(footer(dialog), 'Save');
    expect(dialog.textContent).toContain('The end date cannot be before the start date.');
    expect(dialog.textContent).toContain('Use at most 300 characters.');
    expect(PracticePlanApi.createTask).not.toHaveBeenCalled();
  });

  it('edits a vocabulary task with its chapter positions resolved to chapters', async () => {
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book: makeBookDetail(3) });
    vi.mocked(PracticePlanApi.updateTask).mockResolvedValue({ task: planTask({}) });
    const task = planTask({
      id: 3,
      title: 'Chapters',
      taskType: 'vocabulary',
      resource: { bookId: 1, chapterPositions: [3, 2] },
      planId: '0f0e0d0c-0b0a-4908-8706-050403020100',
    });
    const { dialog: opening } = open({ mode: 'edit', task });
    const dialog = await opening;
    expect(dialog.textContent).toContain('Edit task');
    expect(PracticeApi.getBook).toHaveBeenCalledWith(1);
    expect(dialog.querySelector('.chapter-picker-stub output')?.textContent).toBe(
      '1|[{"id":103,"position":3},{"id":102,"position":2}]|true',
    );
    await click(footer(dialog), 'Save');
    expect(PracticePlanApi.updateTask).toHaveBeenCalledWith(3, {
      title: 'Chapters',
      taskType: 'vocabulary',
      startDate: TODAY,
      repeatRule: 'once',
      resource: { bookId: 1, chapterPositions: [2, 3] },
      note: '',
      isTemplate: false,
    });
  });

  it('takes the book and chapters chosen in the picker', async () => {
    vi.mocked(PracticePlanApi.createTask).mockResolvedValue({ task: planTask({}) });
    const { dialog: opening } = open({ mode: 'add', date: TODAY });
    const dialog = await opening;
    await typeInto(dialog.querySelector<HTMLInputElement>('input.p-inputtext'), 'New book');
    await click(dialog, 'pick');
    await click(footer(dialog), 'Save');
    expect(vi.mocked(PracticePlanApi.createTask).mock.calls[0]?.[0].resource).toEqual({
      bookId: 4,
      chapterPositions: [1],
    });
  });

  it('drops the link to a deleted word book', async () => {
    vi.mocked(PracticeApi.getBook).mockRejectedValue(new ApiError('', 404, 'book_not_found'));
    vi.mocked(PracticePlanApi.updateTask).mockResolvedValue({ task: planTask({}) });
    const task = planTask({
      taskType: 'vocabulary',
      title: 'Old book',
      resource: { bookId: 9, chapterPositions: [1] },
    });
    const { dialog: opening } = open({ mode: 'edit', task });
    const dialog = await opening;
    expect(dialog.querySelector('.chapter-picker-stub output')?.textContent).toBe(
      'undefined|[]|true',
    );
    await click(footer(dialog), 'Save');
    expect(vi.mocked(PracticePlanApi.updateTask).mock.calls[0]?.[1].resource).toEqual({});
  });

  it('shows a retryable error when the chapters of the task cannot be loaded', async () => {
    vi.mocked(PracticeApi.getBook)
      .mockRejectedValueOnce(new ApiError('', 0, 'network'))
      .mockResolvedValue({ book: makeBookDetail(2) });
    const task = planTask({
      taskType: 'vocabulary',
      resource: { bookId: 1, chapterPositions: [1] },
    });
    const { dialog: opening } = open({ mode: 'edit', task });
    const dialog = await opening;
    expect(dialog.querySelector('.practice-async-state--error')?.textContent).toContain(
      'Cannot reach the server',
    );
    expect(buttonByText(footer(dialog), 'Save').disabled).toBe(true);
    await click(dialog, 'Retry');
    expect(dialog.querySelector('.chapter-picker-stub')).not.toBeNull();
    expect(buttonByText(footer(dialog), 'Save').disabled).toBe(false);
  });

  it('saves the form as a common task instead', async () => {
    vi.mocked(PracticePlanApi.createTask).mockResolvedValue({ task: planTask({}) });
    const review = planTask({
      id: 5,
      title: 'Daily review',
      taskType: 'review',
      resource: { bookId: 7 },
    });
    const { dialog: opening, onSaved } = open({ mode: 'edit', task: review });
    const dialog = await opening;
    await click(footer(dialog), 'Save as common task');
    expect(PracticePlanApi.updateTask).not.toHaveBeenCalled();
    expect(PracticePlanApi.createTask).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Daily review', resource: { bookId: 7 }, isTemplate: true }),
    );
    expect(onSaved).toHaveBeenCalledWith('template');
  });

  it('creates a task from a common task on the chosen day', async () => {
    vi.mocked(PracticePlanApi.createTask).mockResolvedValue({ task: planTask({}) });
    const template = planTask({
      id: 9,
      title: 'Listening hour',
      taskType: 'listening',
      startDate: '2026-01-05',
      repeatRule: 'daily',
      endDate: '2026-01-30',
      resource: { materialId: 3 },
      isTemplate: true,
    });
    const { dialog: opening } = open({ mode: 'fromTemplate', task: template, date: '2026-12-02' });
    const dialog = await opening;
    expect(dialog.textContent).toContain('New task from a common task');
    expect(dialog.textContent).not.toContain('Save as common task');
    expect(dialog.querySelector('.material-picker-stub')?.textContent).toBe('material 3');
    await click(footer(dialog), 'Save');
    expect(PracticePlanApi.createTask).toHaveBeenCalledWith({
      title: 'Listening hour',
      taskType: 'listening',
      startDate: '2026-12-02',
      repeatRule: 'daily',
      resource: { materialId: 3 },
      note: '',
      isTemplate: false,
    });
  });

  it('keeps the dialog open with the reason when saving fails', async () => {
    vi.mocked(PracticePlanApi.createTask).mockRejectedValue(
      new ApiError('', 500, 'internal_error'),
    );
    const { dialog: opening, onVisible } = open({ mode: 'add', date: TODAY });
    const dialog = await opening;
    await typeInto(dialog.querySelector<HTMLInputElement>('input.p-inputtext'), 'Words');
    await click(footer(dialog), 'Save');
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'The server ran into a problem',
    );
    expect(onVisible).not.toHaveBeenCalledWith(false);
  });
});

describe('PlanGeneratorDialog', () => {
  // `completed` alone marks a practised chapter (a completed session may have no accuracy).
  const chapters = (practised: number[]): WordBookChapter[] =>
    makeBookDetail(3).chapters.map((chapter) =>
      practised.includes(chapter.position) ? { ...chapter, completed: true as const } : chapter,
    );
  const result: PlanGenerateResult = {
    planId: '0f0e0d0c-0b0a-4908-8706-050403020100',
    tasks: [planTask({ id: 40, taskType: 'vocabulary' })],
  };

  const open = async (practised: number[] = [1]) => {
    const custom = makeBookDetail(3, { id: 2, kind: 'custom', title: 'My words' });
    delete custom.builtinKey;
    vi.mocked(PracticeApi.listBooks).mockResolvedValue({
      books: [custom, makeBookDetail(3, { id: 1, inLibrary: false })],
    });
    vi.mocked(PracticeApi.getBook).mockResolvedValue({
      book: makeBookDetail(3, { chapters: chapters(practised) }),
    });
    const onGenerated = vi.fn();
    const dialog = await mountWithConfirm(PlanGeneratorDialog, {
      visible: true,
      defaultDate: TODAY,
      onGenerated,
    });
    return { dialog, onGenerated };
  };

  it('previews the days and generates by chapters per day with a review task', async () => {
    vi.mocked(PracticePlanApi.generatePlan).mockResolvedValue(result);
    const { dialog, onGenerated } = await open([1]);
    await choose(dialog, 0, 'IELTS vocabulary');
    expect(PracticeApi.getBook).toHaveBeenCalledWith(1);
    const preview = dialog.querySelector('.plan-generator-preview')?.textContent ?? '';
    expect(preview).toContain('Days2');
    expect(preview).toContain('Chapters2–3');
    expect(preview).toContain('Last dayNov 29, 2026');
    dialog.querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();
    await settle();
    await click(footer(dialog), 'Generate');
    expect(PracticePlanApi.generatePlan).toHaveBeenCalledWith({
      bookId: 1,
      startDate: TODAY,
      chaptersPerDay: 1,
      title: 'Word book: IELTS vocabulary — daily chapters',
      reviewTitle: 'Daily review',
    });
    expect(onGenerated).toHaveBeenCalledWith(result, false);
    expect(warn.mock.calls.flat().join(' ')).not.toContain('[intlify]');
  });

  it('generates by a target date from a chosen start chapter', async () => {
    vi.mocked(PracticePlanApi.generatePlan).mockResolvedValue(result);
    const { dialog } = await open([1]);
    await choose(dialog, 0, 'My words');
    await choose(dialog, 1, 'Chapter 1');
    await click(dialog, 'Target date');
    const [, target] = dateInputs(dialog);
    expect(target?.value).toBe('2026-12-27');
    await typeInto(target ?? null, '2026-11-29');
    expect(dialog.querySelector('.plan-generator-preview')?.textContent).toContain(
      'Chapters per day2',
    );
    await click(footer(dialog), 'Generate');
    expect(PracticePlanApi.generatePlan).toHaveBeenCalledWith({
      bookId: 2,
      startDate: TODAY,
      targetDate: '2026-11-29',
      fromChapterPosition: 1,
      title: 'Word book: My words — daily chapters',
    });
  });

  it('asks before replacing an existing generated plan', async () => {
    vi.mocked(PracticePlanApi.generatePlan)
      .mockRejectedValueOnce(new ApiError('', 409, 'plan_exists'))
      .mockResolvedValue(result);
    const { dialog, onGenerated } = await open([1]);
    await choose(dialog, 0, 'IELTS vocabulary');
    await click(footer(dialog), 'Generate');
    const confirm = document.body.querySelector<HTMLElement>('.p-confirmdialog');
    expect(confirm?.textContent).toContain('Replace the existing plan?');
    expect(confirm?.textContent).toContain('on or after Nov 28, 2026');
    expect(confirm?.textContent).toContain(
      'Replacing deletes those tasks together with their check-ins, and this cannot be undone.',
    );
    confirm?.querySelector<HTMLButtonElement>('.p-confirmdialog-accept-button')?.click();
    await settle();
    expect(PracticePlanApi.generatePlan).toHaveBeenCalledTimes(2);
    expect(vi.mocked(PracticePlanApi.generatePlan).mock.calls[1]?.[0]).toMatchObject({
      bookId: 1,
      replace: true,
    });
    expect(onGenerated).toHaveBeenCalledWith(result, true);
  });

  it('explains a book whose chapters are all practised and does not generate', async () => {
    const { dialog } = await open([1, 2, 3]);
    await choose(dialog, 0, 'IELTS vocabulary');
    expect(dialog.textContent).toContain('Every chapter of this word book has been practiced.');
    await click(footer(dialog), 'Generate');
    expect(PracticePlanApi.generatePlan).not.toHaveBeenCalled();
  });

  it('validates the book and the target date', async () => {
    const { dialog } = await open([1]);
    await dialogEntered(dialog);
    await click(footer(dialog), 'Generate');
    expect(dialog.textContent).toContain('Choose a word book.');
    const book = dialog.querySelector('.p-select [role="combobox"]');
    expect(book?.getAttribute('aria-invalid')).toBe('true');
    expect(description(book)).toBe('Choose a word book.');
    await vi.waitFor(() => expect(document.activeElement).toBe(book));
    await choose(dialog, 0, 'IELTS vocabulary');
    await click(dialog, 'Target date');
    await typeInto(dateInputs(dialog)[1] ?? null, TODAY);
    await click(footer(dialog), 'Generate');
    expect(dialog.textContent).toContain('The target date must be after the start date.');
    expect(PracticePlanApi.generatePlan).not.toHaveBeenCalled();
  });

  it('turns the server’s no_words_available into the plan’s own explanation', async () => {
    vi.mocked(PracticePlanApi.generatePlan).mockRejectedValue(
      new ApiError('', 409, 'no_words_available'),
    );
    const { dialog } = await open([1]);
    await choose(dialog, 0, 'IELTS vocabulary');
    await click(footer(dialog), 'Generate');
    expect(dialog.querySelector('.plan-form__error')?.textContent).toContain(
      'Every chapter of this word book has been practiced.',
    );
  });

  it('says that a word book is needed first', async () => {
    vi.mocked(PracticeApi.listBooks).mockResolvedValue({ books: [] });
    const dialog = await mountWithConfirm(PlanGeneratorDialog, {
      visible: true,
      defaultDate: TODAY,
    });
    expect(dialog.textContent).toContain(
      'There are no word books yet. Add one under “Word books” first.',
    );
    expect(buttonByText(footer(dialog), 'Generate').disabled).toBe(true);
  });
});
