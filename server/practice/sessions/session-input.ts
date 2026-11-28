import type {
  ErrorWordQuery,
  WordSessionKind,
  WordSessionMode,
} from '../../../src/models/practice';
import {
  PRACTICE_LIMITS,
  WORD_SESSION_MODES,
  WORD_STEP_MODES,
} from '../../../src/constants/practice';
import { toWordKey } from '../../../src/shared/practice-words';
import {
  HttpError,
  intInRange,
  localDateParam,
  optionalString,
  stringArray,
} from '../../http-helpers';
import { WORD_SESSION_KINDS } from './session-record';

/** `StartWordSessionInput` after validation, with the defaults filled in. */
export interface StartSessionRequest {
  kind: WordSessionKind;
  mode: WordSessionMode;
  localDate: string;
  bookId?: number;
  chapterId?: number;
  /** Normalised word keys, duplicates removed (first wins). */
  wordKeys?: string[];
  errorFilter?: ErrorWordQuery;
  limit: number;
  dailyLimit: number;
  shuffle: boolean;
  includeMastered: boolean;
}

type CounterField = 'totalItems' | 'completedItems' | 'correctItems' | 'wrongItems';
export type SessionCounters = Partial<Record<CounterField, number>>;

export const COUNTER_FIELDS: readonly CounterField[] = [
  'totalItems',
  'completedItems',
  'correctItems',
  'wrongItems',
];

const DEFAULT_REVIEW_SIZE = 50;
const DEFAULT_DAILY_LIMIT = 100;
const MAX_COUNT = 1_000_000;
const MAX_FILTER_TEXT = 100;
/** Characters of JSON one `meta` may take. */
const MAX_META_LENGTH = 16_000;

type FieldParser = (value: unknown, field: string) => unknown;

export function invalid(message: string): HttpError {
  return new HttpError(400, 'validation_failed', message);
}

export function isAbsent(value: unknown): value is undefined | null {
  return value === undefined || value === null;
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  throw invalid(`${field} 的取值不合法`);
}

export function optionalBoolean(value: unknown, field: string): boolean | undefined {
  if (isAbsent(value)) return undefined;
  if (typeof value !== 'boolean') throw invalid(`${field} 必须是布尔值`);
  return value;
}

export function requiredBoolean(value: unknown, field: string): boolean {
  const parsed = optionalBoolean(value, field);
  if (parsed === undefined) throw invalid(`${field} 不能为空`);
  return parsed;
}

export function plainObject(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalid(`${field} 必须是对象`);
  }
  return value as Record<string, unknown>;
}

/** A positive database id, or undefined when absent. */
export function optionalId(value: unknown, field: string): number | undefined {
  return isAbsent(value) ? undefined : intInRange(value, field, 1, Number.MAX_SAFE_INTEGER);
}

/** Any finite number, rounded and clamped to 0…max (never rejected for its size). */
export function clampedNumber(value: unknown, field: string, max: number): number | undefined {
  if (isAbsent(value)) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw invalid(`${field} 必须是数字`);
  return Math.min(Math.max(Math.round(value), 0), max);
}

/** The progress counters present in the body (each 0…1 000 000). */
export function parseCounters(body: Record<string, unknown>): SessionCounters {
  const counters: SessionCounters = {};
  for (const field of COUNTER_FIELDS) {
    const value = body[field];
    if (!isAbsent(value)) counters[field] = intInRange(value, field, 0, MAX_COUNT);
  }
  return counters;
}

export function optionalMeta(value: unknown): Record<string, unknown> | undefined {
  if (isAbsent(value)) return undefined;
  const meta = plainObject(value, 'meta');
  if (JSON.stringify(meta).length > MAX_META_LENGTH) throw invalid('meta 内容过大');
  return meta;
}

function optionalWordKeys(value: unknown): string[] | undefined {
  if (isAbsent(value)) return undefined;
  const keys = stringArray(value, 'wordKeys', PRACTICE_LIMITS.selectionWordKeys).map(toWordKey);
  return [...new Set(keys.filter((key) => key !== ''))];
}

// The mistake-book filter of GET /words/errors; page, pageSize and sample do not apply here.
const ERROR_FILTER_FIELDS: Readonly<Record<string, FieldParser>> = {
  q: (value, field) => optionalString(value, field, MAX_FILTER_TEXT) || undefined,
  bookId: optionalId,
  chapterId: optionalId,
  mode: (value, field) => oneOf(value, WORD_STEP_MODES, field),
  minWrong: (value, field) => intInRange(value, field, 1, MAX_COUNT),
  from: localDateParam,
  to: localDateParam,
};

function parseErrorFilter(value: unknown): ErrorWordQuery {
  const source = plainObject(value, 'errorFilter');
  const filter: Record<string, unknown> = {};
  for (const [key, parse] of Object.entries(ERROR_FILTER_FIELDS)) {
    const raw = source[key];
    const parsed = isAbsent(raw) || raw === '' ? undefined : parse(raw, `errorFilter.${key}`);
    if (parsed !== undefined) filter[key] = parsed;
  }
  // Every key comes from ERROR_FILTER_FIELDS, whose parsers return the field's type.
  return filter;
}

/** Drops the entries whose value is undefined (optional fields are omitted, never undefined). */
function definedOnly<T extends Record<string, unknown>>(
  fields: T,
): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}

/** Validates a `StartWordSessionInput` body (SPEC 6.6): review + walkman is rejected here. */
export function parseStartRequest(body: Record<string, unknown>): StartSessionRequest {
  const kind = oneOf(body.kind, WORD_SESSION_KINDS, 'kind');
  const mode = oneOf(body.mode, WORD_SESSION_MODES, 'mode');
  if (kind === 'review' && mode === 'walkman') throw invalid('复习不能使用随身听模式');
  const { reviewSessionSize: size, reviewDailyLimit: daily } = PRACTICE_LIMITS;
  return {
    kind,
    mode,
    localDate: localDateParam(body.localDate, 'localDate'),
    ...definedOnly({
      bookId: optionalId(body.bookId, 'bookId'),
      chapterId: optionalId(body.chapterId, 'chapterId'),
      wordKeys: optionalWordKeys(body.wordKeys),
      errorFilter: isAbsent(body.errorFilter) ? undefined : parseErrorFilter(body.errorFilter),
    }),
    limit: intInRange(body.limit, 'limit', size.min, size.max, DEFAULT_REVIEW_SIZE),
    dailyLimit: intInRange(
      body.dailyLimit,
      'dailyLimit',
      daily.min,
      daily.max,
      DEFAULT_DAILY_LIMIT,
    ),
    shuffle: optionalBoolean(body.shuffle, 'shuffle') ?? false,
    includeMastered: optionalBoolean(body.includeMastered, 'includeMastered') ?? false,
  };
}
