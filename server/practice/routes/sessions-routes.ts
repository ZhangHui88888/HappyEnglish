import { json, readJsonObject, requiredInt } from '../../http-helpers';
import type { PracticeRoute, PracticeRouteContext } from '../route-table';
import { recordAttempts } from '../sessions/record-attempts';
import { createActivitySession, listSessions, patchSession } from '../sessions/session-updates';
import { loadWordSessionState, startWordSession } from '../sessions/start-session';

function sessionId({ params }: PracticeRouteContext): number {
  return requiredInt(params[0], 'id');
}

// 练习会话：/api/practice/sessions…、/api/practice/activity-sessions
export const sessionsRoutes: PracticeRoute[] = [
  {
    method: 'GET',
    pattern: /^\/api\/practice\/sessions$/,
    handle: async ({ url }) => json({ sessions: await listSessions(url.searchParams) }),
  },
  {
    method: 'POST',
    pattern: /^\/api\/practice\/sessions$/,
    handle: async ({ request }) => json(await startWordSession(await readJsonObject(request)), 201),
  },
  {
    method: 'GET',
    pattern: /^\/api\/practice\/sessions\/(\d+)$/,
    handle: async (context) => json(await loadWordSessionState(sessionId(context))),
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/practice\/sessions\/(\d+)$/,
    handle: async (context) => {
      const id = sessionId(context);
      return json({ session: await patchSession(id, await readJsonObject(context.request)) });
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/practice\/sessions\/(\d+)\/attempts$/,
    handle: async (context) => {
      const id = sessionId(context);
      return json({ states: await recordAttempts(id, await readJsonObject(context.request)) });
    },
  },
  {
    method: 'POST',
    pattern: /^\/api\/practice\/activity-sessions$/,
    handle: async ({ request }) =>
      json({ session: await createActivitySession(await readJsonObject(request)) }, 201),
  },
];
