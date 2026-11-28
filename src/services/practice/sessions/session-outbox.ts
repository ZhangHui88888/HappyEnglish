/** Pure helpers of the session reporter: attempt clean-up, client ids, progress patches. */
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { AttemptInput, SessionPatchInput } from 'src/models/practice';

/** A progress update before the reporter adds the local date. */
export type SessionUpdate = Omit<SessionPatchInput, 'localDate'>;

type AttemptFields = Omit<AttemptInput, 'clientId'>;

/** The longest response time the server stores (SPEC 6.7), in ms. */
const MAX_RESPONSE_MS = PRACTICE_LIMITS.responseMs;

/**
 * The attempt as the server accepts it: the answer cut to the stored length (never inside a
 * surrogate pair), the response time a whole number of ms within the stored range.
 */
export function sanitizeAttempt(attempt: AttemptFields): AttemptFields {
  const { answer, responseMs, ...rest } = attempt;
  const kept = answer?.slice(0, PRACTICE_LIMITS.answerLength).replace(/[\uD800-\uDBFF]$/, '');
  const time =
    responseMs !== undefined && Number.isFinite(responseMs)
      ? Math.min(Math.max(Math.round(responseMs), 0), MAX_RESPONSE_MS)
      : undefined;
  return {
    ...rest,
    ...(kept ? { answer: kept } : {}),
    ...(time === undefined ? {} : { responseMs: time }),
  };
}

/**
 * A random RFC 4122 version 4 id. `crypto.randomUUID` only exists in secure contexts; a
 * tablet opening the dev server by its LAN address gets the same format from random bytes.
 */
export function newClientId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

/**
 * One patch with the effect of `older` followed by `newer`: active time is added up, a
 * completion is kept, meta is merged (newer wins), every other field comes from `newer`.
 */
export function mergePatches(
  older: SessionPatchInput | undefined,
  newer: SessionPatchInput | undefined,
): SessionPatchInput | undefined {
  if (!older || !newer) return newer ?? older;
  const activeMsDelta = (older.activeMsDelta ?? 0) + (newer.activeMsDelta ?? 0);
  const meta = older.meta || newer.meta ? { ...older.meta, ...newer.meta } : undefined;
  return {
    ...older,
    ...newer,
    ...(activeMsDelta > 0 ? { activeMsDelta } : {}),
    ...(older.isCompleted || newer.isCompleted ? { isCompleted: true } : {}),
    ...(meta ? { meta } : {}),
  };
}

/**
 * The part of `patch` to send now and what stays for the next request: the server adds at
 * most `limit` ms of active time per call, so more time goes out in several calls, the
 * counters, meta and completion with the last one.
 */
export function splitPatch(
  patch: SessionPatchInput,
  limit: number,
): { now: SessionPatchInput; later: SessionPatchInput | undefined } {
  const { activeMsDelta, ...rest } = patch;
  const delta = Math.max(0, Math.round(activeMsDelta ?? 0));
  if (delta > limit) {
    return {
      now: { localDate: patch.localDate, activeMsDelta: limit },
      later: { ...patch, activeMsDelta: delta - limit },
    };
  }
  return { now: delta > 0 ? { ...rest, activeMsDelta: delta } : rest, later: undefined };
}
