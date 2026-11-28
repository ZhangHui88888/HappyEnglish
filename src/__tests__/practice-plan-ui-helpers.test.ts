import { describe, expect, it } from 'vitest';
import type { PracticeSession, WordBookChapter, WordBookSummary } from 'src/models/practice';
import type { PlanRange, PlanTask } from 'src/models/practice-plan';
import {
  addMonths,
  datesBetween,
  isMonthKey,
  lastDayOf,
  monthWeeks,
  moveDate,
  shiftMonth,
  visibleRange,
  weekdayIndex,
} from 'src/services/practice/plan/plan-calendar';
import {
  formatLocalDate,
  monthTitle,
  positionRuns,
  weekdayNames,
} from 'src/services/practice/plan/plan-format';
import {
  blankGeneratorForm,
  fitTitle,
  generateInput,
  generatorBooks,
  previewPlan,
  validateGeneratorForm,
  type PlanGeneratorForm,
} from 'src/services/practice/plan/plan-generator';
import {
  dayTasks,
  occursOn,
  summarizeDays,
  tasksOn,
} from 'src/services/practice/plan/plan-occurrence';
import {
  chaptersCompletedOn,
  isRegularCompletedSession,
  pickStartChapter,
} from 'src/services/practice/plan/plan-start';
import {
  blankTaskForm,
  chapterRefsAt,
  isLocalDate,
  taskFormFrom,
  taskInputFromForm,
  taskInputFromTask,
  validateTaskForm,
  type PlanTaskForm,
} from 'src/services/practice/plan/plan-task-form';
import { makeBookDetail, makeSession } from './practice-fixtures';

function task(overrides: Partial<PlanTask> = {}): PlanTask {
  return {
    id: 1,
    title: 'Task',
    taskType: 'custom',
    startDate: '2026-11-10',
    repeatRule: 'once',
    resource: {},
    note: '',
    isTemplate: false,
    ...overrides,
  };
}

function chapter(position: number, overrides: Partial<WordBookChapter> = {}): WordBookChapter {
  return {
    id: 100 + position,
    position,
    wordCount: 50,
    learnedWords: 0,
    masteredWords: 0,
    ...overrides,
  };
}

describe('plan calendar grid', () => {
  it('builds Monday-first weeks with the neighbouring months filling the edges', () => {
    const weeks = monthWeeks('2026-11');
    expect(weeks).toHaveLength(6);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    // 1 November 2026 is a Sunday: six leading days from October.
    expect(weeks[0]?.map((day) => day.date)).toEqual([
      '2026-10-26',
      '2026-10-27',
      '2026-10-28',
      '2026-10-29',
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
    ]);
    expect(weeks[0]?.map((day) => day.inMonth)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    // 30 November is a Monday: six trailing days from December.
    expect(weeks[5]?.map((day) => `${day.day}:${day.inMonth}`)).toEqual([
      '30:true',
      '1:false',
      '2:false',
      '3:false',
      '4:false',
      '5:false',
      '6:false',
    ]);
  });

  it('needs no leading or trailing days for a month that starts on Monday and ends on Sunday', () => {
    const weeks = monthWeeks('2027-02');
    expect(weeks).toHaveLength(4);
    expect(weeks.flat().every((day) => day.inMonth)).toBe(true);
    expect(visibleRange('2027-02')).toEqual({ from: '2027-02-01', to: '2027-02-28' });
  });

  it('computes the visible range, weekdays and month arithmetic', () => {
    expect(visibleRange('2026-11')).toEqual({ from: '2026-10-26', to: '2026-12-06' });
    expect(visibleRange('2026-12')).toEqual({ from: '2026-11-30', to: '2027-01-03' });
    expect(weekdayIndex('2026-11-30')).toBe(0);
    expect(weekdayIndex('2026-11-28')).toBe(5);
    expect(weekdayIndex('2023-12-31')).toBe(6);
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-11', -23)).toBe('2024-12');
    expect(lastDayOf('2028-02')).toBe('2028-02-29');
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28');
    expect(shiftMonth('2026-11-15', -1)).toBe('2026-10-15');
    expect(datesBetween('2026-11-29', '2026-12-02')).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
    expect(() => addMonths('2026-13', 1)).toThrow(RangeError);
  });

  it('moves the selected day with the calendar keys', () => {
    expect(moveDate('2026-11-28', 'ArrowLeft')).toBe('2026-11-27');
    expect(moveDate('2026-11-30', 'ArrowRight')).toBe('2026-12-01');
    expect(moveDate('2026-11-28', 'ArrowUp')).toBe('2026-11-21');
    expect(moveDate('2026-11-28', 'ArrowDown')).toBe('2026-12-05');
    expect(moveDate('2026-11-28', 'Home')).toBe('2026-11-23');
    expect(moveDate('2026-11-28', 'End')).toBe('2026-11-29');
    expect(moveDate('2026-11-28', 'PageUp')).toBe('2026-10-28');
    expect(moveDate('2026-12-31', 'PageDown')).toBe('2027-01-31');
    expect(moveDate('2026-11-28', 'Enter')).toBeUndefined();
  });

  it('tells the month keys from the day keys', () => {
    expect(isMonthKey('PageUp')).toBe(true);
    expect(isMonthKey('PageDown')).toBe(true);
    expect(['ArrowLeft', 'ArrowDown', 'Home', 'End', 'Enter'].some(isMonthKey)).toBe(false);
  });
});

describe('plan occurrence', () => {
  it('lets a once task occur on its start date only', () => {
    const once = task({ startDate: '2026-11-10' });
    expect(occursOn(once, '2026-11-10')).toBe(true);
    expect(occursOn(once, '2026-11-11')).toBe(false);
    expect(occursOn({ ...once, endDate: '2026-11-20' }, '2026-11-12')).toBe(false);
  });

  it('lets a daily task occur from start to end, both included, or open-ended', () => {
    const daily = task({ repeatRule: 'daily', startDate: '2026-11-10', endDate: '2026-11-12' });
    expect(occursOn(daily, '2026-11-09')).toBe(false);
    expect(occursOn(daily, '2026-11-10')).toBe(true);
    expect(occursOn(daily, '2026-11-12')).toBe(true);
    expect(occursOn(daily, '2026-11-13')).toBe(false);
    const open = task({ repeatRule: 'daily', startDate: '2026-11-10' });
    expect(occursOn(open, '2030-01-01')).toBe(true);
    expect(occursOn(open, '2026-11-09')).toBe(false);
  });

  it('never lets a template occur', () => {
    const template = task({ isTemplate: true, repeatRule: 'daily', startDate: '2026-01-01' });
    expect(occursOn(template, '2026-11-10')).toBe(false);
    expect(tasksOn([template, task()], '2026-11-10').map((entry) => entry.id)).toEqual([1]);
  });

  it('summarises each day and lists the tasks of a day with check-ins and hints', () => {
    const range: PlanRange = {
      tasks: [
        task({ id: 1, taskType: 'vocabulary', startDate: '2026-11-11' }),
        task({ id: 2, repeatRule: 'daily', startDate: '2026-11-10' }),
      ],
      completions: [{ taskId: 2, date: '2026-11-10' }],
      doneHints: [
        { taskId: 1, date: '2026-11-11' },
        { taskId: 1, date: '2026-11-11' },
      ],
    };
    const summaries = summarizeDays(range, ['2026-11-09', '2026-11-10', '2026-11-11']);
    expect(summaries.get('2026-11-09')).toEqual({ total: 0, done: 0 });
    expect(summaries.get('2026-11-10')).toEqual({ total: 1, done: 1 });
    expect(summaries.get('2026-11-11')).toEqual({ total: 2, done: 0 });
    expect(
      dayTasks(range, '2026-11-11').map((entry) => [entry.task.id, entry.completed, entry.hinted]),
    ).toEqual([
      [1, false, true],
      [2, false, false],
    ]);
    // A hint is not shown again once the task is ticked off.
    const ticked = { ...range, completions: [{ taskId: 1, date: '2026-11-11' }] };
    expect(dayTasks(ticked, '2026-11-11')[0]).toMatchObject({ completed: true, hinted: false });
  });
});

describe('plan formatting', () => {
  it('names the weekdays from Monday in the UI language', () => {
    expect(weekdayNames('en-US', 'short')).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
    expect(weekdayNames('zh-CN', 'short')[0]).toBe('周一');
    expect(weekdayNames('de-DE', 'long')[6]).toBe('Sonntag');
  });

  it('formats months and local dates without a time-zone shift', () => {
    expect(monthTitle('2026-11', 'en-US')).toBe('November 2026');
    expect(formatLocalDate('2026-11-28', 'en-US', { dateStyle: 'full' })).toBe(
      'Saturday, November 28, 2026',
    );
  });

  it('writes chapter positions as compact runs', () => {
    expect(positionRuns([5, 3, 4, 8, 3])).toBe('3–5, 8');
    expect(positionRuns([2])).toBe('2');
    expect(positionRuns([])).toBe('');
  });
});

describe('plan start helpers', () => {
  const regular = (overrides: Partial<PracticeSession> = {}): PracticeSession =>
    makeSession({ isCompleted: true, localDate: '2026-11-28', ...overrides });

  it('recognises completed regular chapter sessions', () => {
    expect(isRegularCompletedSession(regular())).toBe(true);
    expect(isRegularCompletedSession(regular({ isCompleted: false }))).toBe(false);
    expect(isRegularCompletedSession(regular({ mode: 'walkman' }))).toBe(false);
    expect(isRegularCompletedSession(regular({ meta: { subset: true } }))).toBe(false);
    expect(isRegularCompletedSession(regular({ meta: { studyMode: true } }))).toBe(false);
    expect(isRegularCompletedSession(regular({ meta: { studyMode: false } }))).toBe(true);
    expect(isRegularCompletedSession(regular({ kind: 'review' }))).toBe(false);
  });

  it('collects the chapters practised on a date', () => {
    const sessions = [
      regular({ chapter: { id: 101, position: 1 } }),
      regular({ chapter: { id: 102, position: 2 }, localDate: '2026-11-27' }),
      regular({ chapter: { id: 103, position: 3 }, mode: 'walkman' }),
    ];
    expect([...chaptersCompletedOn(sessions, '2026-11-28')]).toEqual([101]);
  });

  it('starts with the first listed chapter not done today, else the first listed one', () => {
    const chapters = [chapter(1), chapter(2), chapter(3)];
    expect(pickStartChapter(chapters, [2, 3], new Set([102]))?.position).toBe(3);
    expect(pickStartChapter(chapters, [3, 1], new Set())?.position).toBe(3);
    expect(pickStartChapter(chapters, [2, 3], new Set([102, 103]))?.position).toBe(2);
    expect(pickStartChapter(chapters, [9, 2], new Set())?.position).toBe(2);
    expect(pickStartChapter(chapters, [9], new Set())).toBeUndefined();
  });
});

describe('plan generator helpers', () => {
  const form = (overrides: Partial<PlanGeneratorForm> = {}): PlanGeneratorForm => ({
    ...blankGeneratorForm('2026-12-01'),
    bookId: 1,
    ...overrides,
  });
  // Chapter 2 has a completed regular session without any answered word: no accuracy, but the
  // server counts it as practised (`completed`), so the preview must skip it as well.
  const chapters = [
    chapter(1, { completed: true, lastAccuracy: 0.9 }),
    chapter(2, { completed: true }),
    chapter(3),
    chapter(4, { completed: true, lastAccuracy: 1 }),
    chapter(5),
  ];

  it('validates book, dates and pace', () => {
    expect(validateGeneratorForm(form())).toEqual({});
    expect(validateGeneratorForm(form({ bookId: undefined }))).toEqual({ book: 'bookRequired' });
    expect(validateGeneratorForm(form({ startDate: '2026-02-30' }))).toEqual({
      startDate: 'dateInvalid',
    });
    expect(validateGeneratorForm(form({ chaptersPerDay: 21 }))).toEqual({ pace: 'chaptersPerDay' });
    expect(validateGeneratorForm(form({ chaptersPerDay: 1.5 }))).toEqual({
      pace: 'chaptersPerDay',
    });
    expect(validateGeneratorForm(form({ pace: 'target', targetDate: '2026-12-01' }))).toEqual({
      pace: 'targetAfterStart',
    });
    expect(validateGeneratorForm(form({ pace: 'target', targetDate: '' }))).toEqual({
      pace: 'dateInvalid',
    });
  });

  it('previews a plan by chapters per day from the first unpractised chapter', () => {
    expect(previewPlan(chapters, form({ chaptersPerDay: 2 }))).toEqual({
      firstPosition: 3,
      lastPosition: 5,
      chapterCount: 3,
      chaptersPerDay: 2,
      days: 2,
      lastDate: '2026-12-02',
    });
  });

  it('previews a plan by target date (start and target day included) or from a chosen chapter', () => {
    const byTarget = previewPlan(chapters, form({ pace: 'target', targetDate: '2026-12-02' }));
    expect(byTarget).toMatchObject({ chaptersPerDay: 2, days: 2, lastDate: '2026-12-02' });
    expect(previewPlan(chapters, form({ fromPosition: 1 }))).toMatchObject({
      firstPosition: 1,
      chapterCount: 5,
      days: 5,
      lastDate: '2026-12-05',
    });
  });

  it('has nothing to preview when every chapter is practised', () => {
    const done = chapters.map((entry) => ({ ...entry, completed: true as const }));
    expect(previewPlan(done, form())).toBeUndefined();
    expect(previewPlan([], form())).toBeUndefined();
  });

  it('fits a localised title into the length limit by shortening the book name', () => {
    const build = (name: string): string => `Word book: ${name} — daily chapters`;
    expect(fitTitle(build, 'IELTS', 60)).toBe('Word book: IELTS — daily chapters');
    const long = fitTitle(build, 'A very long custom word book name that never ends', 40);
    expect(long).toHaveLength(40);
    expect(long).toContain('…');
    expect(long.endsWith('— daily chapters')).toBe(true);
  });

  it('builds the request with exactly one pace and the optional fields', () => {
    const titles = { title: 'T', reviewTitle: 'R' };
    expect(generateInput(1, form({ chaptersPerDay: 3 }), titles, false)).toEqual({
      bookId: 1,
      startDate: '2026-12-01',
      chaptersPerDay: 3,
      title: 'T',
    });
    expect(
      generateInput(
        1,
        form({ pace: 'target', targetDate: '2026-12-20', fromPosition: 4, withReview: true }),
        titles,
        true,
      ),
    ).toEqual({
      bookId: 1,
      startDate: '2026-12-01',
      targetDate: '2026-12-20',
      fromChapterPosition: 4,
      title: 'T',
      reviewTitle: 'R',
      replace: true,
    });
  });

  it('lists library and custom books first', () => {
    const book = (id: number, overrides: Partial<WordBookSummary>): WordBookSummary => ({
      ...makeBookDetail(1, { id, inLibrary: false }),
      ...overrides,
    });
    const ordered = generatorBooks([
      book(1, {}),
      book(2, { inLibrary: true }),
      book(3, { kind: 'custom' }),
      book(4, {}),
    ]);
    expect(ordered.map((entry) => entry.id)).toEqual([2, 3, 1, 4]);
  });
});

describe('plan task form', () => {
  const form = (overrides: Partial<PlanTaskForm> = {}): PlanTaskForm => ({
    ...blankTaskForm('2026-11-28'),
    title: 'Read',
    ...overrides,
  });

  it('validates title, note, dates and chapter count', () => {
    expect(validateTaskForm(form())).toEqual({});
    expect(validateTaskForm(form({ title: '   ' }))).toEqual({ title: 'titleRequired' });
    expect(validateTaskForm(form({ title: 'x'.repeat(61) }))).toEqual({ title: 'tooLong' });
    expect(validateTaskForm(form({ title: ` ${'x'.repeat(60)} ` }))).toEqual({});
    expect(validateTaskForm(form({ note: 'n'.repeat(301) }))).toEqual({ note: 'tooLong' });
    expect(validateTaskForm(form({ startDate: '' }))).toEqual({ startDate: 'dateInvalid' });
    expect(validateTaskForm(form({ repeatRule: 'daily', endDate: '2026-11-27' }))).toEqual({
      endDate: 'endBeforeStart',
    });
    // A once task ignores its end date.
    expect(validateTaskForm(form({ repeatRule: 'once', endDate: '2026-11-27' }))).toEqual({});
    const chapters = Array.from({ length: 501 }, (_unused, index) => ({
      id: index,
      position: index + 1,
    }));
    expect(validateTaskForm(form({ chapters }))).toEqual({ resource: 'tooManyChapters' });
    expect(isLocalDate('2026-11-31')).toBe(false);
  });

  it('builds the input: trimmed text, end date only for daily tasks, sorted chapter positions', () => {
    const input = taskInputFromForm(
      form({
        title: '  Words  ',
        note: ' note ',
        repeatRule: 'daily',
        endDate: '2026-12-05',
        bookId: 1,
        chapters: [
          { id: 103, position: 3 },
          { id: 101, position: 1 },
        ],
      }),
      false,
    );
    expect(input).toEqual({
      title: 'Words',
      taskType: 'vocabulary',
      startDate: '2026-11-28',
      endDate: '2026-12-05',
      repeatRule: 'daily',
      resource: { bookId: 1, chapterPositions: [1, 3] },
      note: 'note',
      isTemplate: false,
    });
    expect(taskInputFromForm(form({ endDate: '2026-12-05' }), true)).toMatchObject({
      isTemplate: true,
      resource: {},
    });
    expect(taskInputFromForm(form({ bookId: 2 }), false).resource).toEqual({ bookId: 2 });
    expect(
      taskInputFromForm(form({ taskType: 'listening', materialId: 5, bookId: 2 }), false).resource,
    ).toEqual({ materialId: 5 });
  });

  it('keeps the resource of a type without editor only while the type stays the same', () => {
    const review = task({ taskType: 'review', resource: { bookId: 7 }, planId: 'p' });
    expect(taskInputFromForm(form({ taskType: 'review' }), false, review).resource).toEqual({
      bookId: 7,
    });
    expect(taskInputFromForm(form({ taskType: 'custom' }), false, review).resource).toEqual({});
  });

  it('turns tasks into forms and back into input', () => {
    const daily = task({
      taskType: 'vocabulary',
      repeatRule: 'daily',
      endDate: '2026-11-20',
      resource: { bookId: 1, chapterPositions: [2] },
      note: 'n',
    });
    const refs = chapterRefsAt(makeBookDetail(3).chapters, [3, 9, 2]);
    expect(refs).toEqual([
      { id: 103, position: 3 },
      { id: 102, position: 2 },
    ]);
    expect(taskFormFrom(daily, { bookId: 1, chapters: refs })).toMatchObject({
      endDate: '2026-11-20',
      bookId: 1,
      chapters: refs,
      materialId: undefined,
    });
    expect(taskInputFromTask(daily, true)).toEqual({
      title: 'Task',
      taskType: 'vocabulary',
      startDate: '2026-11-10',
      endDate: '2026-11-20',
      repeatRule: 'daily',
      resource: { bookId: 1, chapterPositions: [2] },
      note: 'n',
      isTemplate: true,
    });
  });
});
