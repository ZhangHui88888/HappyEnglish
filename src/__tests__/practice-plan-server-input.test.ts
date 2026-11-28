import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../server/http-helpers';
import {
  parseGenerateInput,
  parseResource,
  parseTaskInput,
} from '../../server/practice/plan/plan-input';
import { INSERT_TASK_SQL, RANGE_TASKS_SQL } from '../../server/practice/plan/plan-sql';
import {
  dispatchRoutes,
  practiceErrorResponse,
  type PracticeRoute,
} from '../../server/practice/route-table';
import { planRoutes } from '../../server/practice/routes/plan-routes';

const { query, clientQuery } = vi.hoisted(() => ({ query: vi.fn(), clientQuery: vi.fn() }));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: (operation: (client: unknown) => Promise<unknown>) =>
    operation({ query: clientQuery }),
}));

const TASK = {
  title: 'Chapter words',
  taskType: 'vocabulary',
  startDate: '2026-11-28',
  repeatRule: 'daily',
};
const GENERATE = { bookId: 3, startDate: '2026-11-28', title: 'Words', chaptersPerDay: 2 };
const PLAN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function send(method: PracticeRoute['method'], path: string, body?: string): Promise<Response> {
  const init: RequestInit = body === undefined ? { method } : { method, body };
  const request = new Request(`http://localhost/api/practice/plan${path}`, init);
  return dispatchRoutes(planRoutes, request)
    .catch(practiceErrorResponse)
    .then((response) => {
      if (!response) throw new Error(`no route for ${method} ${path}`);
      return response;
    });
}

async function outcome(response: Response): Promise<[number, unknown]> {
  const body = (await response.json()) as { code?: unknown };
  return [response.status, body.code];
}

function rejected(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof HttpError) return `${error.status} ${error.code}`;
    throw error;
  }
  return 'accepted';
}

beforeEach(() => {
  query.mockReset();
  clientQuery.mockReset();
  query.mockResolvedValue({ rows: [], rowCount: 0 });
});

describe('request bodies that are not JSON objects', () => {
  it.each([
    ['POST', '/tasks'],
    ['PUT', '/tasks/1'],
    ['PUT', '/tasks/1/completion'],
    ['POST', '/generate'],
  ] as const)('%s %s answers 400 validation_failed', async (method, path) => {
    for (const body of ['', 'not json', '[]', 'null', '7']) {
      expect(await outcome(await send(method, path, body))).toEqual([400, 'validation_failed']);
    }
    expect(query).not.toHaveBeenCalled();
    expect(clientQuery).not.toHaveBeenCalled();
  });
});

describe('PlanTaskInput validation', () => {
  const longTitle = 'x'.repeat(61);
  const fivehundredAndOne = Array.from({ length: 501 }, (_, index) => index + 1);

  it.each<[string, Record<string, unknown>]>([
    ['missing title', { title: undefined }],
    ['empty title', { title: '' }],
    ['blank title', { title: '   ' }],
    ['61-character title', { title: longTitle }],
    ['non-string title', { title: 7 }],
    ['unknown taskType', { taskType: 'reading' }],
    ['missing taskType', { taskType: undefined }],
    ['unknown repeatRule', { repeatRule: 'weekly' }],
    ['missing repeatRule', { repeatRule: undefined }],
    ['missing startDate', { startDate: undefined }],
    ['impossible startDate', { startDate: '2026-02-30' }],
    ['unpadded startDate', { startDate: '2026-1-05' }],
    ['startDate with a time', { startDate: '2026-11-28T00:00:00Z' }],
    ['malformed endDate', { endDate: '2026-13-01' }],
    ['endDate before startDate', { endDate: '2026-11-27' }],
    ['malformed endDate on a once task', { repeatRule: 'once', endDate: 'tomorrow' }],
    ['301-character note', { note: 'n'.repeat(301) }],
    ['non-string note', { note: 3 }],
    ['non-boolean isTemplate', { isTemplate: 'yes' }],
    ['resource that is a string', { resource: 'book 3' }],
    ['resource that is an array', { resource: [3] }],
    ['bookId 0', { resource: { bookId: 0 } }],
    ['negative bookId', { resource: { bookId: -3 } }],
    ['fractional bookId', { resource: { bookId: 1.5 } }],
    ['textual bookId', { resource: { bookId: 'three' } }],
    ['chapterPositions that is not an array', { resource: { bookId: 3, chapterPositions: 2 } }],
    ['chapter position 0', { resource: { bookId: 3, chapterPositions: [1, 0] } }],
    ['fractional chapter position', { resource: { bookId: 3, chapterPositions: [1.5] } }],
    ['501 chapter positions', { resource: { bookId: 3, chapterPositions: fivehundredAndOne } }],
    ['chapter positions without bookId', { resource: { chapterPositions: [1, 2] } }],
    ['materialId 0', { resource: { materialId: 0 } }],
  ])('rejects %s with 400 on POST and PUT', async (_name, change) => {
    const body = JSON.stringify({ ...TASK, ...change });
    expect(await outcome(await send('POST', '/tasks', body))).toEqual([400, 'validation_failed']);
    expect(await outcome(await send('PUT', '/tasks/4', body))).toEqual([400, 'validation_failed']);
    expect(query).not.toHaveBeenCalled();
  });

  it.each<[string, Record<string, unknown>]>([
    ['60-character title', { title: '词'.repeat(60) }],
    ['300-character note', { note: 'n'.repeat(300) }],
    ['endDate equal to startDate', { endDate: '2026-11-28' }],
    [
      '500 chapter positions',
      { resource: { bookId: 3, chapterPositions: fivehundredAndOne.slice(1) } },
    ],
    ['null optional fields', { endDate: null, note: null, isTemplate: null, resource: null }],
  ])('accepts a %s', async (_name, change) => {
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    query.mockResolvedValueOnce({
      rows: [
        {
          id: '1',
          title: 'Chapter words',
          task_type: 'vocabulary',
          start_date: '2026-11-28',
          end_date: null,
          repeat_rule: 'daily',
          resource: {},
          note: '',
          is_template: false,
          plan_id: null,
        },
      ],
    });
    const response = await send('POST', '/tasks', JSON.stringify({ ...TASK, ...change }));
    expect(response.status).toBe(201);
    expect(query.mock.calls[0]?.[0]).toBe(INSERT_TASK_SQL);
  });

  it('rejects an id beyond 15 digits in the path', async () => {
    const body = JSON.stringify(TASK);
    expect(await outcome(await send('PUT', '/tasks/1234567890123456', body))).toEqual([
      400,
      'validation_failed',
    ]);
  });

  it('normalises the values it stores', () => {
    expect(
      parseTaskInput({
        ...TASK,
        title: '  Words  ',
        repeatRule: 'once',
        endDate: '2026-12-01',
        note: '  later ',
      }),
    ).toStrictEqual({
      title: 'Words',
      taskType: 'vocabulary',
      startDate: '2026-11-28',
      repeatRule: 'once',
      resource: {},
      note: 'later',
      isTemplate: false,
    });
    expect(parseTaskInput({ ...TASK, endDate: '2026-12-01' }).endDate).toBe('2026-12-01');
  });

  it('keeps only the known resource fields, deduplicates chapters and drops empty lists', () => {
    expect(
      parseResource({ bookId: '3', chapterPositions: [4, 2, 4, '2'], materialId: 8, other: 1 }),
    ).toStrictEqual({ bookId: 3, chapterPositions: [4, 2], materialId: 8 });
    expect(parseResource({ bookId: 3, chapterPositions: [] })).toStrictEqual({ bookId: 3 });
    expect(parseResource({ bookId: null, materialId: undefined })).toStrictEqual({});
    expect(parseResource(undefined)).toStrictEqual({});
  });
});

describe('GET /plan/tasks range validation', () => {
  it.each([
    ['?to=2026-11-30'],
    ['?from=2026-11-01'],
    ['?from=2026-11-31&to=2026-12-01'],
    ['?from=2026-11-01&to=20261130'],
    ['?from=2026-12-01&to=2026-11-30'],
    ['?from=2026-11-01&to=2027-02-09'],
  ])('rejects %s', async (search) => {
    expect(await outcome(await send('GET', `/tasks${search}`))).toEqual([400, 'validation_failed']);
    expect(query).not.toHaveBeenCalled();
  });

  it('accepts a single day', async () => {
    const response = await send('GET', '/tasks?from=2026-11-28&to=2026-11-28');
    expect(response.status).toBe(200);
    expect(query.mock.calls[0]).toEqual([RANGE_TASKS_SQL, ['2026-11-28', '2026-11-28']]);
  });
});

describe('completion validation', () => {
  it.each<[string, Record<string, unknown>]>([
    ['missing date', { completed: true }],
    ['impossible date', { date: '2026-04-31', completed: true }],
    ['missing completed', { date: '2026-11-28' }],
    ['string completed', { date: '2026-11-28', completed: 'true' }],
    ['numeric completed', { date: '2026-11-28', completed: 1 }],
  ])('rejects a %s', async (_name, body) => {
    const response = await send('PUT', '/tasks/3/completion', JSON.stringify(body));
    expect(await outcome(response)).toEqual([400, 'validation_failed']);
    expect(query).not.toHaveBeenCalled();
  });
});

describe('PlanGenerateInput validation', () => {
  it.each<[string, Record<string, unknown>]>([
    ['missing bookId', { bookId: undefined }],
    ['bookId 0', { bookId: 0 }],
    ['textual bookId', { bookId: 'three' }],
    ['impossible startDate', { startDate: '2026-02-29' }],
    ['missing title', { title: undefined }],
    ['blank title', { title: '  ' }],
    ['61-character title', { title: 'x'.repeat(61) }],
    ['both chaptersPerDay and targetDate', { targetDate: '2026-12-31' }],
    ['neither chaptersPerDay nor targetDate', { chaptersPerDay: undefined }],
    ['chaptersPerDay 0', { chaptersPerDay: 0 }],
    ['chaptersPerDay 21', { chaptersPerDay: 21 }],
    ['fractional chaptersPerDay', { chaptersPerDay: 1.5 }],
    ['targetDate equal to startDate', { chaptersPerDay: undefined, targetDate: '2026-11-28' }],
    ['targetDate before startDate', { chaptersPerDay: undefined, targetDate: '2026-11-01' }],
    ['malformed targetDate', { chaptersPerDay: undefined, targetDate: '2026/12/31' }],
    ['fromChapterPosition 0', { fromChapterPosition: 0 }],
    ['empty reviewTitle', { reviewTitle: '' }],
    ['blank reviewTitle', { reviewTitle: '   ' }],
    ['61-character reviewTitle', { reviewTitle: 'r'.repeat(61) }],
    ['non-string reviewTitle', { reviewTitle: true }],
    ['non-boolean replace', { replace: 'yes' }],
  ])('rejects %s', async (_name, change) => {
    const response = await send('POST', '/generate', JSON.stringify({ ...GENERATE, ...change }));
    expect(await outcome(response)).toEqual([400, 'validation_failed']);
    expect(clientQuery).not.toHaveBeenCalled();
  });

  it('normalises a valid body', () => {
    expect(
      parseGenerateInput({ ...GENERATE, title: ' Words ', reviewTitle: ' Review ' }),
    ).toStrictEqual({
      bookId: 3,
      startDate: '2026-11-28',
      pace: { chaptersPerDay: 2 },
      title: 'Words',
      reviewTitle: 'Review',
      replace: false,
    });
    expect(
      parseGenerateInput({
        ...GENERATE,
        chaptersPerDay: null,
        targetDate: '2026-12-31',
        fromChapterPosition: 4,
        reviewTitle: null,
        replace: true,
      }),
    ).toStrictEqual({
      bookId: 3,
      startDate: '2026-11-28',
      pace: { targetDate: '2026-12-31' },
      fromChapterPosition: 4,
      title: 'Words',
      replace: true,
    });
    expect(rejected(() => parseGenerateInput({ ...GENERATE, chaptersPerDay: 20 }))).toBe(
      'accepted',
    );
  });
});

describe('DELETE /plan/generated/:planId validation', () => {
  it.each([['not-a-uuid'], ['aaaaaaaaaaaa4aaa8aaaaaaaaaaaaaaaaaaa'], [`${PLAN_ID}0`]])(
    'rejects %s',
    async (planId) => {
      expect(await outcome(await send('DELETE', `/generated/${planId}`))).toEqual([
        400,
        'validation_failed',
      ]);
      expect(query).not.toHaveBeenCalled();
    },
  );
});
