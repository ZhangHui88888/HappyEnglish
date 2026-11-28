/**
 * Sends a word session's attempts and progress to the server (SPEC 6.6). Attempts wait in an
 * outbox and go out in batches, one request at a time, every few seconds, when the page is
 * hidden and when the owning scope ends. Attempts not confirmed yet are also kept in this
 * browser (`session-outbox-store.ts`), so a reload or an API outage does not lose them, and a
 * page that is going away sends what is waiting with `keepalive` requests. Works in a component
 * and in a detached effect scope (a run of `active-runs.ts`): it only uses `onScopeDispose`.
 */
import { onScopeDispose, ref, type Ref } from 'vue';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { AttemptInput, LearnerWordState, SessionPatchInput } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import {
  mergePatches,
  newClientId,
  sanitizeAttempt,
  splitPatch,
  type SessionUpdate,
} from 'src/services/practice/sessions/session-outbox';
import {
  firstBatch,
  isRetryable,
  readStoredAttempts,
  sendKeepalive,
  storeAttempts,
  type StoredAttempt,
} from 'src/services/practice/sessions/session-outbox-store';
import { toLocalDate } from 'src/utils/practice-dates';

/** Members are plain functions: destructuring them is safe. */
export interface SessionReporter {
  /** Adds an attempt to the outbox with a fresh client id and today's local date. */
  queueAttempt: (attempt: Omit<AttemptInput, 'clientId'>) => void;
  /**
   * Sends everything waiting now. Never rejects; resolves when all is sent, or when a
   * request failed and its retry was scheduled.
   */
  flush: () => Promise<void>;
  /**
   * Sends progress with today's local date, after every queued attempt (so a completion
   * never overtakes its attempts). Never rejects; updates waiting for a retry are merged.
   */
  patch: (update: SessionUpdate) => Promise<void>;
  /** The page is going away: sends what is waiting with requests that outlive it. */
  sendOnExit: () => void;
  /** True once something was rejected by the server (4xx) and dropped. */
  failed: Ref<boolean>;
  /** Attempts not saved yet because a request failed and waits for its retry. */
  unsent: Ref<number>;
  /** Newest learner state per word key from the attempt responses. */
  states: Ref<Record<string, LearnerWordState>>;
}

type SendResult = 'sent' | 'dropped' | 'retry';

const FLUSH_INTERVAL_MS = 3_000;
const RETRY_FIRST_MS = 1_000;
const RETRY_MAX_MS = 30_000;

export function useSessionReporter(sessionId: number): SessionReporter {
  const failed = ref(false);
  const unsent = ref(0);
  const states = ref<Record<string, LearnerWordState>>({});
  /** Left unconfirmed by an earlier run of this session; sent first. */
  const outbox: StoredAttempt[] = readStoredAttempts(sessionId);
  /** The batch whose request is out; it stays stored until the server confirmed it. */
  let inFlight: StoredAttempt[] = [];
  let pendingPatch: SessionPatchInput | undefined;
  /** Drains run one after another, so only one request is ever in flight. */
  let chain: Promise<void> = Promise.resolve();
  /** Drains queued on the chain and not finished yet. */
  let queuedDrains = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let retryDelay = RETRY_FIRST_MS;
  let disposed = false;

  const keep = (): void => storeAttempts(sessionId, [...inFlight, ...outbox]);
  const attemptsPath = `/practice/sessions/${sessionId}/attempts`;

  async function sendBatch(batch: StoredAttempt[]): Promise<SendResult> {
    const localDate = batch[0]?.localDate ?? toLocalDate();
    inFlight = batch;
    try {
      const response = await PracticeApi.postAttempts(sessionId, {
        localDate,
        attempts: batch.map((queued) => queued.attempt),
      });
      const received = response.states.map((state) => [state.wordKey, state] as const);
      states.value = { ...states.value, ...Object.fromEntries(received) };
      return 'sent';
    } catch (error) {
      if (!isRetryable(error)) return 'dropped';
      outbox.unshift(...batch);
      return 'retry';
    } finally {
      inFlight = [];
      keep();
    }
  }

  async function sendPatch(update: SessionPatchInput): Promise<SendResult> {
    try {
      await PracticeApi.patchSession(sessionId, update);
      return 'sent';
    } catch (error) {
      if (!isRetryable(error)) return 'dropped';
      pendingPatch = mergePatches(update, pendingPatch);
      return 'retry';
    }
  }

  function sendNext(): Promise<SendResult> | undefined {
    if (outbox.length > 0) return sendBatch(outbox.splice(0, firstBatch(outbox).length));
    if (!pendingPatch) return undefined;
    const { now, later } = splitPatch(pendingPatch, PRACTICE_LIMITS.activeMsPerPatch);
    pendingPatch = later;
    return sendPatch(now);
  }

  function scheduleRetry(): void {
    unsent.value = outbox.length;
    if (disposed) return;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      void flush();
    }, retryDelay);
    retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
  }

  /** Sends until nothing is left, or schedules a retry when a request has to be repeated. */
  async function drain(): Promise<void> {
    for (let request = sendNext(); request; request = sendNext()) {
      const result = await request;
      if (result === 'retry') {
        scheduleRetry();
        return;
      }
      if (result === 'dropped') failed.value = true;
      else retryDelay = RETRY_FIRST_MS;
    }
    unsent.value = 0;
  }

  function flush(): Promise<void> {
    clearTimeout(retryTimer);
    retryTimer = undefined;
    queuedDrains += 1;
    chain = chain.then(drain).finally(() => {
      queuedDrains -= 1;
    });
    return chain;
  }

  /** Background sending: skipped while a drain is queued or running, or a retry is waiting. */
  function flushWhenIdle(): void {
    if (queuedDrains === 0 && retryTimer === undefined && outbox.length > 0) void flush();
  }

  function queueAttempt(attempt: Omit<AttemptInput, 'clientId'>): void {
    const queued = { ...sanitizeAttempt(attempt), clientId: newClientId() };
    outbox.push({ localDate: toLocalDate(), attempt: queued });
    keep();
    if (retryTimer !== undefined) unsent.value = outbox.length;
    if (outbox.length >= PRACTICE_LIMITS.attemptBatch) flushWhenIdle();
  }

  function patch(update: SessionUpdate): Promise<void> {
    pendingPatch = mergePatches(pendingPatch, { ...update, localDate: toLocalDate() });
    return flush();
  }

  function sendOnExit(): void {
    for (let waiting = [...inFlight, ...outbox]; waiting.length > 0; ) {
      const batch = firstBatch(waiting);
      waiting = waiting.slice(batch.length);
      const localDate = batch[0]?.localDate ?? toLocalDate();
      sendKeepalive(attemptsPath, 'POST', { localDate, attempts: batch.map((one) => one.attempt) });
    }
    for (let rest = pendingPatch; rest; ) {
      const { now, later } = splitPatch(rest, PRACTICE_LIMITS.activeMsPerPatch);
      sendKeepalive(`/practice/sessions/${sessionId}`, 'PATCH', now);
      rest = later;
    }
    pendingPatch = undefined;
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'hidden') void flush();
  }

  const timer = setInterval(flushWhenIdle, FLUSH_INTERVAL_MS);
  document.addEventListener('visibilitychange', onVisibilityChange);
  onScopeDispose(() => {
    disposed = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    // One last try; what still fails stays stored for the next run of the session.
    void flush();
  });

  return { queueAttempt, flush, patch, sendOnExit, failed, unsent, states };
}
