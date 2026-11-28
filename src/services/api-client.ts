/**
 * Shared HTTP client of the practice suite: one error type carrying the server's error code,
 * URL helpers, and a JSON request function.
 */

const API_BASE_URL: string = import.meta.env.VITE_LIBRARY_API_BASE_URL || '/api';

/** A failed API call. `status` is 0 and `code` is `'network'` when no response arrived. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** Absolute path of an API endpoint: `apiUrl('/practice/books')` → `/api/practice/books`. */
export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

/**
 * Query string for the string, number and boolean members of `params`, in member order:
 * `'?a=1&b=x'`, or `''` when nothing is left. `undefined`, `null`, `''` and numbers that are
 * not finite are skipped.
 */
export function toQuery(params: object): string {
  const pairs = Object.entries(params).flatMap(([key, value]: [string, unknown]) =>
    isQueryValue(value) ? [`${encodeURIComponent(key)}=${encodeURIComponent(value)}`] : [],
  );
  return pairs.length > 0 ? `?${pairs.join('&')}` : '';
}

function isQueryValue(value: unknown): value is string | number | boolean {
  if (typeof value === 'string') return value !== '';
  return typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value));
}

const stringField = (body: unknown, field: string): string | undefined => {
  const value = (body as Record<string, unknown> | null)?.[field];
  return typeof value === 'string' && value !== '' ? value : undefined;
};

/** Parsed JSON text, or `undefined` when the text is empty or not JSON. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // An empty or non-JSON body (for example a proxy error page) carries no information.
    return undefined;
  }
}

const failAsNetworkError = (reason: unknown): never => {
  throw new ApiError(reason instanceof Error ? reason.message : String(reason), 0, 'network');
};

/** Gateway answers without a code come from the dev proxy when the Bun API is not running. */
const GATEWAY_STATUSES = new Set([502, 503, 504]);

function errorCode(body: unknown, status: number): string {
  return stringField(body, 'code') ?? (GATEWAY_STATUSES.has(status) ? 'network' : 'unknown');
}

/**
 * Sends a JSON request to `/api` + `path` and gives the parsed response body; a 204 answer
 * gives `undefined`. Every failure is an `ApiError`: `(message, 0, 'network')` when no complete
 * answer arrived (the request failed, was aborted, or the connection broke while the body was
 * read), otherwise `(body.error ?? '', status, body.code ?? 'unknown')` for a status outside
 * 2xx or for a 2xx answer whose body is not JSON. A 502 / 503 / 504 without a code (the dev
 * proxy's answer while the API is down) gets the code `'network'`.
 */
export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(apiUrl(path), { ...init, headers }).catch(failAsNetworkError);
  if (response.status === 204) return undefined as T;
  const body = parseJson(await response.text().catch(failAsNetworkError));
  if (!response.ok || body === undefined) {
    throw new ApiError(
      stringField(body, 'error') ?? '',
      response.status,
      errorCode(body, response.status),
    );
  }
  return body as T;
}
