import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import type { ExampleInput, ExampleSource } from '../../../src/models/practice';
import { toWordKey } from '../../../src/shared/practice-words';
import { HttpError, optionalString, requiredString } from '../../http-helpers';

/** Validation of the PUT /examples body; every failure is HttpError(400, 'validation_failed'). */

const EXAMPLE_SOURCES: ReadonlySet<string> = new Set<ExampleSource>(['ai', 'novel', 'user']);

function invalid(message: string): HttpError {
  return new HttpError(400, 'validation_failed', message);
}

function isExampleSource(value: unknown): value is ExampleSource {
  return typeof value === 'string' && EXAMPLE_SOURCES.has(value);
}

function parseExampleInput(value: unknown, field: string): ExampleInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalid(`${field} 必须是对象`);
  }
  const item = value as Record<string, unknown>;
  if (!isExampleSource(item.source)) throw invalid(`${field}.source 必须是 ai、novel 或 user`);
  const maxLength = PRACTICE_LIMITS.exampleLength;
  const match = optionalString(item.match, `${field}.match`, maxLength);
  return {
    wordKey: toWordKey(requiredString(item.wordKey, `${field}.wordKey`)),
    en: requiredString(item.en, `${field}.en`, maxLength),
    // zh is part of the contract, but a missing translation is stored as ''.
    zh: optionalString(item.zh, `${field}.zh`, maxLength) ?? '',
    source: item.source,
    ...(match ? { match } : {}),
  };
}

/** `examples`: an array of at most 100 `ExampleInput`; `en` / `zh` / `match` ≤ 300 characters. */
export function parseExampleInputs(value: unknown): ExampleInput[] {
  if (!Array.isArray(value)) throw invalid('examples 必须是数组');
  if (value.length > PRACTICE_LIMITS.exampleBatch) {
    throw invalid(`examples 不能超过 ${PRACTICE_LIMITS.exampleBatch} 项`);
  }
  return value.map((item, index) => parseExampleInput(item, `examples[${index}]`));
}
