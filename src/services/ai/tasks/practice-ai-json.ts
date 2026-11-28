import { jsonrepair } from 'jsonrepair';

/** Reading the JSON replies of the practice AI tasks (story, example sentences). */

const CODE_FENCE = /```(?:json)?\s*([\s\S]*?)```/i;

export function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Trimmed string at `record[key]`; '' when it is missing or not a string. */
export function jsonText(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * The JSON object or array of a model reply. Code fences and chatter around it are ignored and
 * small syntax slips (trailing commas, single quotes) are repaired; throws when there is none.
 */
export function extractJson(text: string, kind: 'object' | 'array'): unknown {
  const body = CODE_FENCE.exec(text)?.[1] ?? text;
  const start = body.indexOf(kind === 'object' ? '{' : '[');
  const end = body.lastIndexOf(kind === 'object' ? '}' : ']');
  if (start < 0 || end <= start) throw new Error(`the reply contains no JSON ${kind}`);
  const candidate = body.slice(start, end + 1);
  try {
    return JSON.parse(candidate) as unknown;
  } catch {
    return JSON.parse(jsonrepair(candidate)) as unknown;
  }
}
