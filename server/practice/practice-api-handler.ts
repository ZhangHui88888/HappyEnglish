import { HttpError } from '../http-helpers';
import { dispatchRoutes, practiceErrorResponse, type PracticeRoute } from './route-table';
import { booksRoutes } from './routes/books-routes';
import { listeningRoutes } from './routes/listening-routes';
import { mediaRoutes } from './routes/media-routes';
import { planRoutes } from './routes/plan-routes';
import { sessionsRoutes } from './routes/sessions-routes';
import { statsRoutes } from './routes/stats-routes';
import { storiesRoutes } from './routes/stories-routes';
import { testsRoutes } from './routes/tests-routes';
import { wordsRoutes } from './routes/words-routes';

const PRACTICE_PREFIX = '/api/practice';

const practiceRoutes: readonly PracticeRoute[] = [
  ...booksRoutes,
  ...sessionsRoutes,
  ...wordsRoutes,
  ...mediaRoutes,
  ...statsRoutes,
  ...listeningRoutes,
  ...planRoutes,
  ...testsRoutes,
  ...storiesRoutes,
];

function isPracticePath(pathname: string): boolean {
  return pathname === PRACTICE_PREFIX || pathname.startsWith(`${PRACTICE_PREFIX}/`);
}

/**
 * Any web page can make the browser send a "simple" cross-site POST (a form or text/plain body)
 * to this local API without a CORS preflight; a JSON request always needs one, and this server
 * never approves it. Requiring JSON on every POST keeps other sites from changing learner data.
 */
function isJsonRequest(request: Request): boolean {
  const type = request.headers.get('content-type') ?? '';
  return type.split(';')[0]?.trim().toLowerCase() === 'application/json';
}

/**
 * 练习模块的入口：只认领 /api/practice 下的路径，其余返回 undefined 交回书库分发链。
 * 路由抛出的异常在这里转成 `{ error, code }` 响应，不会落到书库的统一 400 兜底。
 */
export async function handlePracticeApiRequest(request: Request): Promise<Response | undefined> {
  if (!isPracticePath(new URL(request.url).pathname)) return undefined;
  try {
    if (request.method === 'POST' && !isJsonRequest(request)) {
      throw new HttpError(
        415,
        'validation_failed',
        '请求体必须是 JSON（Content-Type: application/json）',
      );
    }
    return await dispatchRoutes(practiceRoutes, request);
  } catch (error) {
    return practiceErrorResponse(error);
  }
}
