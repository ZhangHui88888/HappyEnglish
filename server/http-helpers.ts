/**
 * 练习模块（/api/practice）共用的 HTTP 助手：响应构造、带错误码的异常和入参校验。
 * 校验失败一律抛 HttpError(400, 'validation_failed')；`message` 只进日志，界面按 `code` 取文案。
 */

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const MAX_PAGE = 1_000_000;
const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
// 最多 15 位数字，保证落在安全整数范围内。
const INTEGER_PATTERN = /^-?\d{1,15}$/;

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

function invalid(message: string): HttpError {
  return new HttpError(400, 'validation_failed', message);
}

function isAbsent(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

function parseInteger(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : undefined;
  if (typeof value === 'string' && INTEGER_PATTERN.test(value)) return Number(value);
  return undefined;
}

function trimmedWithin(value: string, field: string, maxLength: number | undefined): string {
  const text = value.trim();
  if (maxLength !== undefined && text.length > maxLength) {
    throw invalid(`${field} 不能超过 ${maxLength} 个字符`);
  }
  return text;
}

function isCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

/** 读取请求体并要求它是 JSON 对象（不是数组、null 或基本类型）。 */
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw invalid('请求体不是合法的 JSON');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw invalid('请求体必须是 JSON 对象');
  }
  return body as Record<string, unknown>;
}

/** 必填字符串：返回去掉首尾空白后的值；去空白后为空或超过 maxLength 都算校验失败。 */
export function requiredString(value: unknown, field: string, maxLength?: number): string {
  if (typeof value !== 'string') throw invalid(`${field} 必须是字符串`);
  const text = trimmedWithin(value, field, maxLength);
  if (!text) throw invalid(`${field} 不能为空`);
  return text;
}

/**
 * 可选字符串：undefined / null 返回 undefined；否则返回去掉首尾空白后的值（可能是空串，
 * 由调用方决定空串表示“清空”还是“未提供”）。
 */
export function optionalString(
  value: unknown,
  field: string,
  maxLength?: number,
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw invalid(`${field} 必须是字符串`);
  return trimmedWithin(value, field, maxLength);
}

/** 必填整数：接受安全整数，或只含数字的字符串（路径参数、查询参数）。 */
export function requiredInt(value: unknown, field: string): number {
  const parsed = parseInteger(value);
  if (parsed === undefined) throw invalid(`${field} 必须是整数`);
  return parsed;
}

/**
 * 闭区间 [min, max] 内的整数。值缺失（undefined / null / 空串）且给了 fallback 时返回 fallback；
 * 超出范围不截断，直接算校验失败。
 */
export function intInRange(
  value: unknown,
  field: string,
  min: number,
  max: number,
  fallback?: number,
): number {
  if (fallback !== undefined && isAbsent(value)) return fallback;
  const parsed = requiredInt(value, field);
  if (parsed < min || parsed > max) throw invalid(`${field} 必须在 ${min} 到 ${max} 之间`);
  return parsed;
}

/** 客户端本地日期：严格的 YYYY-MM-DD，且必须是日历上存在的日期。 */
export function localDateParam(value: unknown, field: string): string {
  const match = typeof value === 'string' ? LOCAL_DATE_PATTERN.exec(value) : null;
  if (!match || !isCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))) {
    throw invalid(`${field} 必须是 YYYY-MM-DD 格式的有效日期`);
  }
  return match[0];
}

/** 字符串数组，最多 maxItems 项；允许空数组，元素原样返回（不去空白、不去重）。 */
export function stringArray(value: unknown, field: string, maxItems: number): string[] {
  if (!Array.isArray(value) || !value.every((item): item is string => typeof item === 'string')) {
    throw invalid(`${field} 必须是字符串数组`);
  }
  if (value.length > maxItems) throw invalid(`${field} 不能超过 ${maxItems} 项`);
  return value;
}

/** 分页参数：page 从 1 起（默认 1），pageSize 默认 50、最大 200；非法值算校验失败。 */
export function pageParams(url: URL): { page: number; pageSize: number; offset: number } {
  const page = intInRange(url.searchParams.get('page'), 'page', 1, MAX_PAGE, 1);
  const pageSize = intInRange(
    url.searchParams.get('pageSize'),
    'pageSize',
    1,
    MAX_PAGE_SIZE,
    DEFAULT_PAGE_SIZE,
  );
  return { page, pageSize, offset: (page - 1) * pageSize };
}
