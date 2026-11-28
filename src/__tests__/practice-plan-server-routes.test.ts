import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { PlanGenerateResult, PlanRange, PlanTask } from 'src/models/practice-plan';
import {
  BOOK_CHAPTERS_SQL,
  BOOK_EXISTS_SQL,
  DELETE_COMPLETION_SQL,
  DELETE_GENERATED_PLAN_SQL,
  DELETE_REPLACED_TASKS_SQL,
  DELETE_TASK_SQL,
  DONE_HINTS_SQL,
  END_REPLACED_DAILY_TASKS_SQL,
  INSERT_COMPLETION_SQL,
  INSERT_GENERATED_TASKS_SQL,
  INSERT_TASK_SQL,
  LOCK_BOOK_PLAN_SQL,
  PLAN_CONFLICTS_SQL,
  RANGE_COMPLETIONS_SQL,
  RANGE_TASKS_SQL,
  TASK_SQL,
  TEMPLATES_SQL,
  UPDATE_TASK_SQL,
} from '../../server/practice/plan/plan-sql';
import type { PlanTaskRow } from '../../server/practice/plan/plan-task-row';
import {
  dispatchRoutes,
  practiceErrorResponse,
  type PracticeRoute,
} from '../../server/practice/route-table';
import { planRoutes } from '../../server/practice/routes/plan-routes';

const { query, clientQuery } = vi.hoisted(() => ({ query: vi.fn(), clientQuery: vi.fn() }));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: (operation: (client: { query: Mock }) => Promise<unknown>) =>
    operation({ query: clientQuery }),
}));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

interface QueryResult {
  rows: readonly unknown[];
  rowCount?: number;
}
type Answer = QueryResult | ((params: unknown[]) => QueryResult);

/** Answers each statement by its SQL text; anything not listed returns no rows. */
function answer(mock: Mock, answers: ReadonlyArray<[string, Answer]>): void {
  const bySql = new Map(answers);
  mock.mockImplementation((sql: string, params: unknown[] = []) => {
    const entry = bySql.get(sql);
    const result = typeof entry === 'function' ? entry(params) : entry;
    return Promise.resolve(result ?? { rows: [], rowCount: 0 });
  });
}

function statements(mock: Mock): string[] {
  return mock.mock.calls.map((call) => call[0] as string);
}

function paramsOf(mock: Mock, sql: string): unknown[] | undefined {
  return mock.mock.calls.find((call) => call[0] === sql)?.[1] as unknown[] | undefined;
}

function row(overrides: Partial<PlanTaskRow> = {}): PlanTaskRow {
  return {
    id: '7',
    title: 'Words',
    task_type: 'vocabulary',
    start_date: '2026-11-28',
    end_date: null,
    repeat_rule: 'once',
    resource: { bookId: 3, chapterPositions: [1, 2] },
    note: '',
    is_template: false,
    plan_id: null,
    ...overrides,
  };
}

async function send(
  method: PracticeRoute['method'],
  path: string,
  body?: unknown,
): Promise<Response> {
  const init: RequestInit =
    body === undefined
      ? { method }
      : { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } };
  const request = new Request(`http://localhost/api/practice/plan${path}`, init);
  const response = await dispatchRoutes(planRoutes, request).catch(practiceErrorResponse);
  if (!response) throw new Error(`no route for ${method} ${path}`);
  return response;
}

async function errorOf(response: Response): Promise<[number, unknown]> {
  const body = (await response.json()) as { code?: unknown };
  return [response.status, body.code];
}

beforeEach(() => {
  query.mockReset();
  clientQuery.mockReset();
});

describe('GET /plan/tasks', () => {
  const rangeRows = [
    row({
      id: '10',
      task_type: 'review',
      start_date: '2026-10-15',
      repeat_rule: 'daily',
      resource: {},
    }),
    row({ id: '2', start_date: '2026-11-01', end_date: '2026-11-10', repeat_rule: 'daily' }),
    row({ id: '1', start_date: '2026-11-02' }),
    row({ id: '8', task_type: 'listening', start_date: '2026-11-03', resource: { materialId: 5 } }),
    row({
      id: '4',
      start_date: '2026-11-06',
      resource: { bookId: 3, chapterPositions: [4] },
      plan_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    }),
  ];

  it('returns the tasks with the completions and hints of the days they occur on', async () => {
    answer(query, [
      [RANGE_TASKS_SQL, { rows: rangeRows }],
      [
        RANGE_COMPLETIONS_SQL,
        {
          rows: [
            { task_id: '1', local_date: '2026-11-02' },
            { task_id: '2', local_date: '2026-11-03' },
            // Left over from before the once task was moved: not a day it occurs on.
            { task_id: '1', local_date: '2026-11-05' },
          ],
        },
      ],
      [
        DONE_HINTS_SQL,
        {
          rows: [
            { task_id: '1', local_date: '2026-11-02' },
            { task_id: '2', local_date: '2026-11-02' },
            { task_id: '4', local_date: '2026-11-05' },
          ],
        },
      ],
    ]);

    const response = await send('GET', '/tasks?from=2026-11-01&to=2026-11-30');
    expect(response.status).toBe(200);
    const range = (await response.json()) as PlanRange;

    expect(range.tasks.map((task) => task.id)).toEqual([10, 2, 1, 8, 4]);
    expect(range.tasks[1]).toEqual<PlanTask>({
      id: 2,
      title: 'Words',
      taskType: 'vocabulary',
      startDate: '2026-11-01',
      endDate: '2026-11-10',
      repeatRule: 'daily',
      resource: { bookId: 3, chapterPositions: [1, 2] },
      note: '',
      isTemplate: false,
    });
    expect(range.tasks[0]).not.toHaveProperty('endDate');
    expect(range.tasks[0]).not.toHaveProperty('planId');
    expect(range.tasks[4]?.planId).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(range.completions).toEqual([
      { taskId: 1, date: '2026-11-02' },
      { taskId: 2, date: '2026-11-03' },
    ]);
    expect(range.doneHints).toEqual([
      { taskId: 1, date: '2026-11-02' },
      { taskId: 2, date: '2026-11-02' },
    ]);

    expect(paramsOf(query, RANGE_TASKS_SQL)).toEqual(['2026-11-01', '2026-11-30']);
    expect(paramsOf(query, RANGE_COMPLETIONS_SQL)).toEqual([
      [10, 2, 1, 8, 4],
      '2026-11-01',
      '2026-11-30',
    ]);
    expect(paramsOf(query, DONE_HINTS_SQL)).toEqual([
      [2, 2, 1, 1, 4],
      [3, 3, 3, 3, 3],
      [1, 2, 1, 2, 4],
      '2026-11-01',
      '2026-11-30',
    ]);
  });

  it('stops after the task query when nothing occurs in the range', async () => {
    answer(query, [[RANGE_TASKS_SQL, { rows: [] }]]);
    const response = await send('GET', '/tasks?from=2026-11-28&to=2026-11-28');
    expect(await response.json()).toEqual({ tasks: [], completions: [], doneHints: [] });
    expect(statements(query)).toEqual([RANGE_TASKS_SQL]);
  });

  it('asks for no hints when no vocabulary task names a book and chapters', async () => {
    answer(query, [
      [
        RANGE_TASKS_SQL,
        {
          rows: [
            row({ id: '1', resource: {} }),
            row({ id: '2', task_type: 'custom', resource: { bookId: 3, chapterPositions: [1] } }),
          ],
        },
      ],
    ]);
    const response = await send('GET', '/tasks?from=2026-11-28&to=2026-11-28');
    expect(((await response.json()) as PlanRange).doneHints).toEqual([]);
    expect(statements(query)).toEqual([RANGE_TASKS_SQL, RANGE_COMPLETIONS_SQL]);
  });

  it('accepts a range of exactly 100 days', async () => {
    answer(query, [[RANGE_TASKS_SQL, { rows: [] }]]);
    expect((await send('GET', '/tasks?from=2026-11-01&to=2027-02-08')).status).toBe(200);
  });
});

describe('GET /plan/templates', () => {
  it('lists the templates', async () => {
    answer(query, [[TEMPLATES_SQL, { rows: [row({ id: '5', is_template: true })] }]]);
    const response = await send('GET', '/templates');
    const body = (await response.json()) as { tasks: PlanTask[] };
    expect(body.tasks.map((task) => [task.id, task.isTemplate])).toEqual([[5, true]]);
    expect(statements(query)).toEqual([TEMPLATES_SQL]);
  });
});

describe('POST / PUT / DELETE /plan/tasks', () => {
  const input = {
    title: '  Chapter words  ',
    taskType: 'vocabulary',
    startDate: '2026-11-28',
    endDate: '2026-12-31',
    repeatRule: 'once',
    resource: { bookId: 3, chapterPositions: [2, 5, 2], extra: true },
  };

  it('creates a task with trimmed title, deduplicated chapters and defaults', async () => {
    answer(query, [[INSERT_TASK_SQL, { rows: [row({ id: '12', title: 'Chapter words' })] }]]);
    const response = await send('POST', '/tasks', input);
    expect(response.status).toBe(201);
    expect(((await response.json()) as { task: PlanTask }).task.id).toBe(12);
    expect(paramsOf(query, INSERT_TASK_SQL)).toEqual([
      'Chapter words',
      'vocabulary',
      '2026-11-28',
      null,
      'once',
      '{"bookId":3,"chapterPositions":[2,5]}',
      '',
      false,
    ]);
  });

  it('keeps the end date of a daily task', async () => {
    answer(query, [[INSERT_TASK_SQL, { rows: [row()] }]]);
    await send('POST', '/tasks', {
      ...input,
      repeatRule: 'daily',
      note: ' every day ',
      isTemplate: true,
      resource: { materialId: 9 },
    });
    expect(paramsOf(query, INSERT_TASK_SQL)).toEqual([
      'Chapter words',
      'vocabulary',
      '2026-11-28',
      '2026-12-31',
      'daily',
      '{"materialId":9}',
      'every day',
      true,
    ]);
  });

  it('replaces a task and keeps its planId', async () => {
    answer(query, [
      [
        UPDATE_TASK_SQL,
        { rows: [row({ id: '4', plan_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })] },
      ],
    ]);
    const response = await send('PUT', '/tasks/4', { ...input, resource: undefined });
    expect(response.status).toBe(200);
    const { task } = (await response.json()) as { task: PlanTask };
    expect([task.id, task.planId]).toEqual([4, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']);
    expect(paramsOf(query, UPDATE_TASK_SQL)).toEqual([
      4,
      'Chapter words',
      'vocabulary',
      '2026-11-28',
      null,
      'once',
      '{}',
      '',
      false,
    ]);
  });

  it('answers 404 task_not_found when the task to replace does not exist', async () => {
    answer(query, [[UPDATE_TASK_SQL, { rows: [] }]]);
    expect(await errorOf(await send('PUT', '/tasks/99', input))).toEqual([404, 'task_not_found']);
  });

  it('deletes a task with 204 and answers 404 for an unknown one', async () => {
    answer(query, [[DELETE_TASK_SQL, { rows: [], rowCount: 1 }]]);
    const deleted = await send('DELETE', '/tasks/4');
    expect([deleted.status, await deleted.text()]).toEqual([204, '']);
    expect(paramsOf(query, DELETE_TASK_SQL)).toEqual([4]);

    answer(query, [[DELETE_TASK_SQL, { rows: [], rowCount: 0 }]]);
    expect(await errorOf(await send('DELETE', '/tasks/5'))).toEqual([404, 'task_not_found']);
  });
});

describe('PUT /plan/tasks/:id/completion', () => {
  const dailyRow = row({
    id: '3',
    start_date: '2026-11-01',
    end_date: '2026-11-10',
    repeat_rule: 'daily',
  });

  it('records a completion on a day the task occurs on', async () => {
    answer(query, [[TASK_SQL, { rows: [dailyRow] }]]);
    const response = await send('PUT', '/tasks/3/completion', {
      date: '2026-11-10',
      completed: true,
    });
    expect(await response.json()).toEqual({ completion: { taskId: 3, date: '2026-11-10' } });
    expect(statements(query)).toEqual([TASK_SQL, INSERT_COMPLETION_SQL]);
    expect(paramsOf(query, INSERT_COMPLETION_SQL)).toEqual([3, '2026-11-10']);
  });

  it('refuses a completion on a day the task does not occur on, and on a template', async () => {
    answer(query, [[TASK_SQL, { rows: [dailyRow] }]]);
    const outside = await send('PUT', '/tasks/3/completion', {
      date: '2026-11-11',
      completed: true,
    });
    expect(await errorOf(outside)).toEqual([400, 'validation_failed']);

    answer(query, [[TASK_SQL, { rows: [row({ id: '3', is_template: true })] }]]);
    const template = await send('PUT', '/tasks/3/completion', {
      date: '2026-11-28',
      completed: true,
    });
    expect(await errorOf(template)).toEqual([400, 'validation_failed']);
    expect(statements(query)).not.toContain(INSERT_COMPLETION_SQL);
  });

  it('removes a completion and answers null, whatever the day', async () => {
    answer(query, [[TASK_SQL, { rows: [dailyRow] }]]);
    const response = await send('PUT', '/tasks/3/completion', {
      date: '2026-12-25',
      completed: false,
    });
    expect(await response.json()).toEqual({ completion: null });
    expect(statements(query)).toEqual([TASK_SQL, DELETE_COMPLETION_SQL]);
    expect(paramsOf(query, DELETE_COMPLETION_SQL)).toEqual([3, '2026-12-25']);
  });

  it('answers 404 task_not_found for an unknown task', async () => {
    answer(query, [[TASK_SQL, { rows: [] }]]);
    const response = await send('PUT', '/tasks/8/completion', {
      date: '2026-11-28',
      completed: false,
    });
    expect(await errorOf(response)).toEqual([404, 'task_not_found']);
    expect(statements(query)).toEqual([TASK_SQL]);
  });
});

describe('POST /plan/generate', () => {
  const sevenChapters = [true, true, false, false, false, false, false].map((completed, index) => ({
    position: index + 1,
    completed,
  }));

  /** Mimics INSERT_GENERATED_TASKS_SQL: one row per array element, ordered by (start_date, id). */
  function inserted(params: unknown[]): QueryResult {
    const [planId, titles, types, dates, rules, resources] = params as [
      string,
      string[],
      PlanTaskRow['task_type'][],
      string[],
      PlanTaskRow['repeat_rule'][],
      string[],
    ];
    const rows = titles.map((title, index) =>
      row({
        id: String(100 + index),
        title,
        task_type: types[index]!,
        start_date: dates[index]!,
        repeat_rule: rules[index]!,
        resource: JSON.parse(resources[index]!) as unknown,
        plan_id: planId,
      }),
    );
    rows.sort((left, right) => left.start_date.localeCompare(right.start_date));
    return { rows };
  }

  function bookWith(
    chapters: ReadonlyArray<{ position: number; completed: boolean }>,
    conflicts = 0,
  ): void {
    answer(clientQuery, [
      [BOOK_EXISTS_SQL, { rows: [{ id: '3' }] }],
      [BOOK_CHAPTERS_SQL, { rows: chapters }],
      [PLAN_CONFLICTS_SQL, { rows: [{ tasks: conflicts }] }],
      [INSERT_GENERATED_TASKS_SQL, inserted],
    ]);
  }

  function generate(body: Record<string, unknown>): Promise<Response> {
    return send('POST', '/generate', {
      bookId: 3,
      startDate: '2026-11-28',
      title: 'Words',
      ...body,
    });
  }

  it('plans chaptersPerDay chapters a day from the first unfinished chapter, plus a review task', async () => {
    bookWith(sevenChapters);
    const response = await generate({ chaptersPerDay: 2, reviewTitle: 'Review' });
    expect(response.status).toBe(201);
    const result = (await response.json()) as PlanGenerateResult;

    expect(result.planId).toMatch(UUID);
    expect(result.tasks.every((task) => task.planId === result.planId)).toBe(true);
    expect(
      result.tasks.map((task) => [task.startDate, task.taskType, task.repeatRule, task.resource]),
    ).toEqual([
      ['2026-11-28', 'vocabulary', 'once', { bookId: 3, chapterPositions: [3, 4] }],
      ['2026-11-28', 'review', 'daily', { bookId: 3 }],
      ['2026-11-29', 'vocabulary', 'once', { bookId: 3, chapterPositions: [5, 6] }],
      ['2026-11-30', 'vocabulary', 'once', { bookId: 3, chapterPositions: [7] }],
    ]);
    expect(result.tasks.find((task) => task.taskType === 'review')).not.toHaveProperty('endDate');

    expect(statements(clientQuery)).toEqual([
      LOCK_BOOK_PLAN_SQL,
      BOOK_EXISTS_SQL,
      BOOK_CHAPTERS_SQL,
      PLAN_CONFLICTS_SQL,
      INSERT_GENERATED_TASKS_SQL,
    ]);
    expect(paramsOf(clientQuery, LOCK_BOOK_PLAN_SQL)).toEqual([3]);
    expect(paramsOf(clientQuery, PLAN_CONFLICTS_SQL)).toEqual([3, '2026-11-28']);
    expect(paramsOf(clientQuery, INSERT_GENERATED_TASKS_SQL)).toEqual([
      result.planId,
      ['Words', 'Words', 'Words', 'Review'],
      ['vocabulary', 'vocabulary', 'vocabulary', 'review'],
      ['2026-11-28', '2026-11-29', '2026-11-30', '2026-11-28'],
      ['once', 'once', 'once', 'daily'],
      [
        '{"bookId":3,"chapterPositions":[3,4]}',
        '{"bookId":3,"chapterPositions":[5,6]}',
        '{"bookId":3,"chapterPositions":[7]}',
        '{"bookId":3}',
      ],
    ]);
  });

  it('spreads the remaining chapters over the days up to targetDate, rounding up', async () => {
    bookWith(sevenChapters.map((chapter) => ({ ...chapter, completed: false })));
    const result = (await (
      await generate({ targetDate: '2026-11-30' })
    ).json()) as PlanGenerateResult;
    // 7 chapters over 3 days → 3 a day, the last day gets the one left.
    expect(result.tasks.map((task) => [task.startDate, task.resource.chapterPositions])).toEqual([
      ['2026-11-28', [1, 2, 3]],
      ['2026-11-29', [4, 5, 6]],
      ['2026-11-30', [7]],
    ]);
    expect(result.tasks.some((task) => task.taskType === 'review')).toBe(false);
  });

  it('starts at fromChapterPosition when it is given', async () => {
    bookWith(sevenChapters);
    const result = (await (
      await generate({ chaptersPerDay: 3, fromChapterPosition: 1 })
    ).json()) as PlanGenerateResult;
    expect(result.tasks.map((task) => task.resource.chapterPositions)).toEqual([
      [1, 2, 3],
      [4, 5, 6],
      [7],
    ]);
  });

  it('answers 404 book_not_found for an unknown book', async () => {
    answer(clientQuery, [[BOOK_EXISTS_SQL, { rows: [] }]]);
    expect(await errorOf(await generate({ chaptersPerDay: 1 }))).toEqual([404, 'book_not_found']);
    expect(statements(clientQuery)).toEqual([LOCK_BOOK_PLAN_SQL, BOOK_EXISTS_SQL]);
  });

  it('answers 404 chapter_not_found when fromChapterPosition is not a chapter of the book', async () => {
    bookWith(sevenChapters);
    const response = await generate({ chaptersPerDay: 1, fromChapterPosition: 8 });
    expect(await errorOf(response)).toEqual([404, 'chapter_not_found']);
    expect(statements(clientQuery)).not.toContain(INSERT_GENERATED_TASKS_SQL);
  });

  it('answers 409 no_words_available when every chapter is already completed', async () => {
    bookWith(sevenChapters.map((chapter) => ({ ...chapter, completed: true })));
    expect(await errorOf(await generate({ chaptersPerDay: 1 }))).toEqual([
      409,
      'no_words_available',
    ]);
    expect(statements(clientQuery)).not.toContain(PLAN_CONFLICTS_SQL);
  });

  it('answers 409 plan_exists when the book has generated tasks from the start date on', async () => {
    bookWith(sevenChapters, 2);
    expect(await errorOf(await generate({ chaptersPerDay: 1 }))).toEqual([409, 'plan_exists']);
    const executed = statements(clientQuery);
    expect(executed).not.toContain(DELETE_REPLACED_TASKS_SQL);
    expect(executed).not.toContain(INSERT_GENERATED_TASKS_SQL);
  });

  it('with replace, removes and ends the old tasks before inserting the new plan', async () => {
    bookWith(sevenChapters, 2);
    const response = await generate({ chaptersPerDay: 5, replace: true });
    expect(response.status).toBe(201);
    expect(statements(clientQuery).slice(3)).toEqual([
      PLAN_CONFLICTS_SQL,
      DELETE_REPLACED_TASKS_SQL,
      END_REPLACED_DAILY_TASKS_SQL,
      INSERT_GENERATED_TASKS_SQL,
    ]);
    expect(paramsOf(clientQuery, DELETE_REPLACED_TASKS_SQL)).toEqual([3, '2026-11-28']);
    expect(paramsOf(clientQuery, END_REPLACED_DAILY_TASKS_SQL)).toEqual([3, '2026-11-28']);
  });

  it('with replace but nothing to replace, only inserts', async () => {
    bookWith(sevenChapters, 0);
    await generate({ chaptersPerDay: 5, replace: true });
    expect(statements(clientQuery)).not.toContain(DELETE_REPLACED_TASKS_SQL);
    expect(statements(clientQuery)).not.toContain(END_REPLACED_DAILY_TASKS_SQL);
  });

  it('gives every generation its own planId', async () => {
    bookWith(sevenChapters);
    const first = (await (await generate({ chaptersPerDay: 7 })).json()) as PlanGenerateResult;
    const second = (await (await generate({ chaptersPerDay: 7 })).json()) as PlanGenerateResult;
    expect(first.planId).not.toBe(second.planId);
  });
});

describe('DELETE /plan/generated/:planId', () => {
  it('deletes every task of the plan and reports how many', async () => {
    answer(query, [[DELETE_GENERATED_PLAN_SQL, { rows: [], rowCount: 4 }]]);
    const response = await send('DELETE', '/generated/AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA');
    expect(await response.json()).toEqual({ deleted: 4 });
    expect(paramsOf(query, DELETE_GENERATED_PLAN_SQL)).toEqual([
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    ]);
  });

  it('answers 0 for a plan that no longer exists', async () => {
    answer(query, [[DELETE_GENERATED_PLAN_SQL, { rows: [], rowCount: 0 }]]);
    const response = await send('DELETE', '/generated/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(await response.json()).toEqual({ deleted: 0 });
  });
});
