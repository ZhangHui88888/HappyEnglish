import { HttpError, json } from '../http-helpers';

const UNIQUE_VIOLATION = '23505';

export interface PracticeRouteContext {
  request: Request;
  url: URL;
  /** 路由正则各捕获组的值，已做 URL 解码；未参与匹配的可选组是空串。 */
  params: string[];
}

export interface PracticeRoute {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** 与完整的 `url.pathname` 匹配（含 `/api/practice` 前缀），写成 `^…$` 的锚定形式。 */
  pattern: RegExp;
  handle(context: PracticeRouteContext): Promise<Response>;
}

function decodeParam(value: string | undefined): string {
  if (value === undefined) return '';
  try {
    return decodeURIComponent(value);
  } catch {
    throw new HttpError(400, 'validation_failed', '路径参数的 URL 编码不合法');
  }
}

function pgErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * 按顺序找第一条方法和路径都匹配的路由并执行；没有匹配时返回 undefined。
 * 路由抛出的异常原样向上抛，由调用方用 practiceErrorResponse 转成响应。
 */
export async function dispatchRoutes(
  routes: readonly PracticeRoute[],
  request: Request,
): Promise<Response | undefined> {
  const url = new URL(request.url);
  for (const route of routes) {
    if (route.method !== request.method) continue;
    // 带 g / y 标志的正则会记住 lastIndex，这里归零以免隔次匹配失败。
    route.pattern.lastIndex = 0;
    const match = route.pattern.exec(url.pathname);
    if (match) {
      return await route.handle({ request, url, params: match.slice(1).map(decodeParam) });
    }
  }
  return undefined;
}

/** HttpError → 自带的状态码和错误码；pg 唯一约束冲突 → 409 conflict；其余 → 500 internal_error。 */
export function practiceErrorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return json({ error: error.message, code: error.code }, error.status);
  }
  if (pgErrorCode(error) === UNIQUE_VIOLATION) {
    return json({ error: '数据已存在或正被同时修改', code: 'conflict' }, 409);
  }
  console.error('[practice-api]', error);
  const message = error instanceof Error ? error.message : '未知错误';
  return json({ error: message, code: 'internal_error' }, 500);
}
