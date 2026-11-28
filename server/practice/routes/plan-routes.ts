import { json, noContent, readJsonObject, requiredInt } from '../../http-helpers';
import { generatePlan } from '../plan/plan-generator';
import {
  parseCompletionInput,
  parseGenerateInput,
  parsePlanId,
  parseRange,
  parseTaskInput,
} from '../plan/plan-input';
import { loadPlanRange } from '../plan/plan-range';
import {
  createTask,
  deleteGeneratedPlan,
  deleteTask,
  listTemplates,
  setCompletion,
  updateTask,
} from '../plan/plan-store';
import type { PracticeRoute, PracticeRouteContext } from '../route-table';

function taskId(context: PracticeRouteContext): number {
  return requiredInt(context.params[0], 'id');
}

// 学习计划：/api/practice/plan…（API.md §2 Study plan，SPEC 6.16）
export const planRoutes: PracticeRoute[] = [
  {
    method: 'GET',
    pattern: /^\/api\/practice\/plan\/tasks$/,
    handle: async ({ url }) => {
      const { from, to } = parseRange(url);
      return json(await loadPlanRange(from, to));
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/practice\/plan\/templates$/,
    handle: async () => json({ tasks: await listTemplates() }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/practice\/plan\/tasks$/,
    handle: async ({ request }) => {
      const values = parseTaskInput(await readJsonObject(request));
      return json({ task: await createTask(values) }, 201);
    },
  },
  {
    method: 'PUT',
    pattern: /^\/api\/practice\/plan\/tasks\/(\d+)$/,
    handle: async (context) => {
      const id = taskId(context);
      const values = parseTaskInput(await readJsonObject(context.request));
      return json({ task: await updateTask(id, values) });
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/practice\/plan\/tasks\/(\d+)$/,
    handle: async (context) => {
      await deleteTask(taskId(context));
      return noContent();
    },
  },
  {
    method: 'PUT',
    pattern: /^\/api\/practice\/plan\/tasks\/(\d+)\/completion$/,
    handle: async (context) => {
      const id = taskId(context);
      const { date, completed } = parseCompletionInput(await readJsonObject(context.request));
      return json({ completion: await setCompletion(id, date, completed) });
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/practice\/plan\/generate$/,
    handle: async ({ request }) => {
      const input = parseGenerateInput(await readJsonObject(request));
      return json(await generatePlan(input), 201);
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/practice\/plan\/generated\/([^/]+)$/,
    handle: async ({ params }) =>
      json({ deleted: await deleteGeneratedPlan(parsePlanId(params[0])) }),
  },
];
