/**
 * Attempts of a session that the server has not confirmed yet, kept in this browser: they
 * survive a reload, a closed tab or an API that is down and go out again the next time the
 * session runs. Sending one twice is harmless, the server ignores a client id it has seen.
 * Also the requests a page that is going away can still make (`keepalive`).
 */
import type { AttemptInput } from 'src/models/practice';
import { ApiError, apiUrl } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { readLocalJson, writeLocalJson } from 'src/utils/local-preferences';
import { PRACTICE_LIMITS } from 'src/constants/practice';

/** An attempt with the local date of the batch it belongs to. */
export interface StoredAttempt {
  localDate: string;
  attempt: AttemptInput;
}

const keyOf = (sessionId: number): string => `happyenglish-practice-outbox-${sessionId}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isStoredAttempt(value: unknown): value is StoredAttempt {
  if (!isRecord(value) || typeof value.localDate !== 'string' || !isRecord(value.attempt)) {
    return false;
  }
  const { clientId, wordKey, isCorrect } = value.attempt;
  return (
    typeof clientId === 'string' && typeof wordKey === 'string' && typeof isCorrect === 'boolean'
  );
}

export function readStoredAttempts(sessionId: number): StoredAttempt[] {
  const stored = readLocalJson(keyOf(sessionId));
  return Array.isArray(stored) ? stored.filter(isStoredAttempt) : [];
}

/** Keeps `attempts` as the unconfirmed ones of the session (none: the entry is removed). */
export function storeAttempts(sessionId: number, attempts: readonly StoredAttempt[]): void {
  writeLocalJson(keyOf(sessionId), attempts.length > 0 ? attempts : undefined);
}

/** The oldest attempts of one local date, at most one batch. */
export function firstBatch(attempts: readonly StoredAttempt[]): StoredAttempt[] {
  const localDate = attempts[0]?.localDate;
  let size = 0;
  while (size < PRACTICE_LIMITS.attemptBatch && attempts[size]?.localDate === localDate) size += 1;
  return attempts.slice(0, size);
}

/** Only a missing answer or a server error may succeed later; any other refusal is final. */
export const isRetryable = (error: unknown): boolean =>
  error instanceof ApiError && (error.status === 0 || error.status >= 500);

/**
 * Sends what an earlier run of the session left unconfirmed, before the session is loaded
 * (so its recorded answers include them). Refused batches are dropped; when a request has to
 * be repeated the rest stays stored for the session's reporter. Never rejects.
 */
export async function sendStoredAttempts(sessionId: number): Promise<void> {
  let waiting = readStoredAttempts(sessionId);
  while (waiting.length > 0) {
    const batch = firstBatch(waiting);
    try {
      await PracticeApi.postAttempts(sessionId, {
        localDate: batch[0]?.localDate ?? '',
        attempts: batch.map((stored) => stored.attempt),
      });
    } catch (error) {
      if (isRetryable(error)) return;
    }
    waiting = waiting.slice(batch.length);
    storeAttempts(sessionId, waiting);
  }
}

/** A JSON request that may outlive the page (`pagehide`); its answer is never read. */
export function sendKeepalive(path: string, method: 'POST' | 'PATCH', body: unknown): void {
  fetch(apiUrl(path), {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {
    // The page is going away; stored attempts are sent again on the next visit.
  });
}
