import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, type EffectScope } from 'vue';
import {
  useSessionReporter,
  type SessionReporter,
} from 'src/composables/practice/sessions/useSessionReporter';
import type { AttemptInput, LearnerWordState } from 'src/models/practice';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { sendStoredAttempts } from 'src/services/practice/sessions/session-outbox-store';
import { makeLearnerState, makeSession } from './practice-fixtures';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const postAttempts = vi.mocked(PracticeApi.postAttempts);
const patchSession = vi.mocked(PracticeApi.patchSession);

let scope: EffectScope | undefined;

function createReporter(sessionId = 7): SessionReporter {
  scope = effectScope(true);
  const reporter = scope.run(() => useSessionReporter(sessionId));
  if (!reporter) throw new Error('reporter not created');
  return reporter;
}

const attempt = (wordKey: string, extra: Partial<AttemptInput> = {}) => ({
  wordKey,
  mode: 'dictation' as const,
  isCorrect: true,
  isFirstTry: true,
  ...extra,
});

const statesFor = (batch: { attempts: AttemptInput[] }): { states: LearnerWordState[] } => ({
  states: batch.attempts.map((sent) =>
    makeLearnerState({ wordKey: sent.wordKey, correctCount: 1 }),
  ),
});

const sentBatches = () => postAttempts.mock.calls.map(([, batch]) => batch);

let uuid = 0;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-28T10:00:00'));
  uuid = 0;
  vi.spyOn(crypto, 'randomUUID').mockImplementation(() => {
    uuid += 1;
    return `00000000-0000-4000-8000-${String(uuid).padStart(12, '0')}`;
  });
  postAttempts.mockReset().mockImplementation((_id, batch) => Promise.resolve(statesFor(batch)));
  patchSession
    .mockReset()
    .mockResolvedValue({ session: makeSession({ id: 7, completedItems: 1 }) });
});

afterEach(() => {
  scope?.stop();
  scope = undefined;
  Reflect.deleteProperty(document, 'visibilityState');
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useSessionReporter: attempts', () => {
  it('sends the outbox every three seconds with client ids and the local date', async () => {
    const reporter = createReporter();
    reporter.queueAttempt(attempt('apple', { answer: 'apple', responseMs: 812.6 }));
    reporter.queueAttempt(attempt('river', { isCorrect: false, wordOutcome: 'wrong' }));
    await vi.advanceTimersByTimeAsync(2_999);
    expect(postAttempts).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(postAttempts).toHaveBeenCalledOnce();
    expect(postAttempts.mock.calls[0]).toEqual([
      7,
      {
        localDate: '2026-11-28',
        attempts: [
          {
            wordKey: 'apple',
            mode: 'dictation',
            isCorrect: true,
            isFirstTry: true,
            answer: 'apple',
            responseMs: 813,
            clientId: '00000000-0000-4000-8000-000000000001',
          },
          {
            wordKey: 'river',
            mode: 'dictation',
            isCorrect: false,
            isFirstTry: true,
            wordOutcome: 'wrong',
            clientId: '00000000-0000-4000-8000-000000000002',
          },
        ],
      },
    ]);
    expect(reporter.states.value.apple).toMatchObject({ wordKey: 'apple', correctCount: 1 });
    expect(Object.keys(reporter.states.value)).toEqual(['apple', 'river']);
  });

  it('sends at most one batch of fifty at a time', async () => {
    const reporter = createReporter();
    let release: () => void = () => undefined;
    postAttempts.mockImplementationOnce(
      (_id, batch) =>
        new Promise((resolve) => {
          release = () => resolve(statesFor(batch));
        }),
    );
    for (let index = 0; index < 120; index += 1) reporter.queueAttempt(attempt(`w${index}`));
    // A full batch goes out at once, without waiting for the timer.
    await vi.advanceTimersByTimeAsync(0);
    expect(postAttempts).toHaveBeenCalledOnce();
    const flushed = reporter.flush();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(postAttempts).toHaveBeenCalledOnce();
    release();
    await flushed;
    expect(sentBatches().map((batch) => batch.attempts.length)).toEqual([50, 50, 20]);
  });

  it('keeps the attempts of one local date together', async () => {
    const reporter = createReporter();
    vi.setSystemTime(new Date('2026-11-28T23:59:58'));
    reporter.queueAttempt(attempt('apple'));
    reporter.queueAttempt(attempt('river'));
    vi.setSystemTime(new Date('2026-11-29T00:00:01'));
    reporter.queueAttempt(attempt('bright'));
    await reporter.flush();
    expect(sentBatches().map((batch) => [batch.localDate, batch.attempts.length])).toEqual([
      ['2026-11-28', 2],
      ['2026-11-29', 1],
    ]);
  });

  it('retries network failures and server errors with a growing delay', async () => {
    const reporter = createReporter();
    postAttempts
      .mockRejectedValueOnce(new ApiError('', 0, 'network'))
      .mockRejectedValueOnce(new ApiError('', 503, 'network'))
      .mockRejectedValueOnce(new ApiError('boom', 500, 'internal_error'));
    reporter.queueAttempt(attempt('apple'));
    await reporter.flush();
    expect(postAttempts).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(postAttempts).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(postAttempts).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(postAttempts).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(postAttempts).toHaveBeenCalledTimes(4);
    const clientIds = new Set(
      postAttempts.mock.calls.map(([, batch]) => batch.attempts[0]?.clientId),
    );
    expect(clientIds.size).toBe(1);
    expect(reporter.failed.value).toBe(false);
    expect(reporter.states.value.apple).toBeDefined();
  });

  it('drops a batch the server rejects and goes on with the next one', async () => {
    const reporter = createReporter();
    postAttempts.mockRejectedValueOnce(new ApiError('invalid', 400, 'validation_failed'));
    vi.setSystemTime(new Date('2026-11-28T23:59:59'));
    reporter.queueAttempt(attempt('apple'));
    vi.setSystemTime(new Date('2026-11-29T00:00:01'));
    reporter.queueAttempt(attempt('river'));
    await reporter.flush();
    expect(postAttempts).toHaveBeenCalledTimes(2);
    expect(reporter.failed.value).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(postAttempts).toHaveBeenCalledTimes(2);
  });

  it('retries nothing but network failures and server errors', async () => {
    const reporter = createReporter();
    postAttempts.mockResolvedValueOnce(undefined as never);
    reporter.queueAttempt(attempt('apple'));
    await reporter.flush();
    expect(reporter.failed.value).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(postAttempts).toHaveBeenCalledOnce();
  });

  it('sends right away when the page is hidden', async () => {
    const reporter = createReporter();
    reporter.queueAttempt(attempt('apple'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(postAttempts).toHaveBeenCalledOnce();
  });

  it('cuts long answers and keeps response times in range', async () => {
    const reporter = createReporter();
    const long = `${'a'.repeat(199)}😀`;
    reporter.queueAttempt(attempt('apple', { answer: long, responseMs: -40 }));
    reporter.queueAttempt(attempt('river', { answer: 'b'.repeat(300), responseMs: 9_000_000 }));
    reporter.queueAttempt(attempt('quiet', { responseMs: Number.NaN }));
    await reporter.flush();
    const [first, second, third] = sentBatches()[0]?.attempts ?? [];
    expect(first?.answer).toBe('a'.repeat(199));
    expect(first?.responseMs).toBe(0);
    expect(second?.answer).toHaveLength(200);
    expect(second?.responseMs).toBe(3_600_000);
    expect(third).not.toHaveProperty('responseMs');
  });

  it('builds RFC 4122 ids itself where crypto.randomUUID is missing', async () => {
    // An insecure context (a LAN address over http) has no crypto.randomUUID.
    vi.spyOn(crypto, 'randomUUID').mockRestore();
    const own = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
    Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: undefined });
    try {
      const reporter = createReporter();
      reporter.queueAttempt(attempt('apple'));
      await reporter.flush();
    } finally {
      if (own) Object.defineProperty(crypto, 'randomUUID', own);
      else Reflect.deleteProperty(crypto, 'randomUUID');
    }
    expect(sentBatches()[0]?.attempts[0]?.clientId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe('useSessionReporter: progress patches', () => {
  it('adds the local date and sends a completion only after every queued attempt', async () => {
    const reporter = createReporter();
    const order: string[] = [];
    postAttempts.mockImplementation((_id, batch) => {
      order.push('attempts');
      return Promise.resolve(statesFor(batch));
    });
    patchSession.mockImplementation(() => {
      order.push('patch');
      return Promise.resolve({ session: makeSession() });
    });
    reporter.queueAttempt(attempt('apple'));
    await reporter.patch({
      completedItems: 1,
      correctItems: 1,
      isCompleted: true,
      activeMsDelta: 900,
    });
    expect(order).toEqual(['attempts', 'patch']);
    expect(patchSession).toHaveBeenCalledWith(7, {
      localDate: '2026-11-28',
      completedItems: 1,
      correctItems: 1,
      isCompleted: true,
      activeMsDelta: 900,
    });
  });

  it('waits with the completion while attempts are retried', async () => {
    const reporter = createReporter();
    postAttempts.mockRejectedValueOnce(new ApiError('', 0, 'network'));
    reporter.queueAttempt(attempt('apple'));
    await reporter.patch({ isCompleted: true });
    expect(patchSession).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(postAttempts).toHaveBeenCalledTimes(2);
    expect(patchSession).toHaveBeenCalledOnce();
  });

  it('merges a patch that could not be sent into the next one', async () => {
    const reporter = createReporter();
    patchSession.mockRejectedValueOnce(new ApiError('', 502, 'network'));
    await reporter.patch({ activeMsDelta: 30_000, completedItems: 3, meta: { studyMode: true } });
    await reporter.patch({ activeMsDelta: 20_000, completedItems: 4, meta: { shown: 1 } });
    expect(patchSession).toHaveBeenLastCalledWith(7, {
      localDate: '2026-11-28',
      activeMsDelta: 50_000,
      completedItems: 4,
      meta: { studyMode: true, shown: 1 },
    });
    expect(patchSession).toHaveBeenCalledTimes(2);
  });

  it('splits active time above the per-request limit over several patches', async () => {
    const reporter = createReporter();
    await reporter.patch({ activeMsDelta: 250_000, totalItems: 5, isCompleted: true });
    expect(patchSession.mock.calls.map(([, update]) => update)).toEqual([
      { localDate: '2026-11-28', activeMsDelta: 120_000 },
      { localDate: '2026-11-28', activeMsDelta: 120_000 },
      { localDate: '2026-11-28', activeMsDelta: 10_000, totalItems: 5, isCompleted: true },
    ]);
  });

  it('drops a patch the server rejects', async () => {
    const reporter = createReporter();
    patchSession.mockRejectedValueOnce(new ApiError('', 404, 'session_not_found'));
    await reporter.patch({ completedItems: 1 });
    expect(reporter.failed.value).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(patchSession).toHaveBeenCalledOnce();
  });
});

describe('useSessionReporter in a run scope', () => {
  it('flushes once more when the scope ends, and retries no more after that', async () => {
    const reporter = createReporter();
    reporter.queueAttempt(attempt('apple'));
    postAttempts.mockRejectedValueOnce(new ApiError('', 0, 'network'));
    scope?.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(postAttempts).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(postAttempts).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('useSessionReporter: answers that could not be saved yet (R-words-8)', () => {
  const STORED = 'happyenglish-practice-outbox-7';
  const stored = (): unknown => JSON.parse(localStorage.getItem(STORED) ?? 'null');

  it('counts the answers waiting for a retry and clears the count once they are sent', async () => {
    const reporter = createReporter();
    postAttempts.mockRejectedValueOnce(new ApiError('', 0, 'network'));
    reporter.queueAttempt(attempt('apple'));
    await reporter.flush();
    expect(reporter.unsent.value).toBe(1);
    reporter.queueAttempt(attempt('river'));
    expect(reporter.unsent.value).toBe(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(reporter.unsent.value).toBe(0);
    expect(
      sentBatches()
        .at(-1)
        ?.attempts.map((sent) => sent.wordKey),
    ).toEqual(['apple', 'river']);
  });

  it('keeps unconfirmed answers in the browser; the next run of the session sends them', async () => {
    const reporter = createReporter();
    postAttempts.mockRejectedValue(new ApiError('', 503, 'network'));
    reporter.queueAttempt(attempt('apple'));
    await reporter.flush();
    scope?.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(stored()).toEqual([
      expect.objectContaining({
        localDate: '2026-11-28',
        attempt: expect.objectContaining({ wordKey: 'apple', clientId: expect.any(String) }),
      }),
    ]);

    postAttempts.mockReset().mockImplementation((_id, batch) => Promise.resolve(statesFor(batch)));
    const next = createReporter();
    await next.flush();
    expect(sentBatches().map((batch) => batch.attempts.map((sent) => sent.wordKey))).toEqual([
      ['apple'],
    ]);
    expect(stored()).toBeNull();
  });

  it('a refused batch is not kept', async () => {
    const reporter = createReporter();
    postAttempts.mockRejectedValueOnce(new ApiError('', 400, 'validation_failed'));
    reporter.queueAttempt(attempt('apple'));
    await reporter.flush();
    expect(reporter.failed.value).toBe(true);
    expect(stored()).toBeNull();
  });

  it('a page that goes away sends what waits with keepalive JSON requests', () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const reporter = createReporter();
      reporter.queueAttempt(attempt('apple'));
      void reporter.patch({ completedItems: 1, activeMsDelta: 4_000 });
      reporter.sendOnExit();
      const requests = fetchMock.mock.calls.map((call) => {
        const [url, init] = call as unknown as [string, RequestInit & { body: string }];
        return {
          url,
          method: init.method,
          keepalive: init.keepalive,
          type: new Headers(init.headers).get('Content-Type'),
          body: JSON.parse(init.body) as unknown,
        };
      });
      expect(requests).toEqual([
        {
          url: '/api/practice/sessions/7/attempts',
          method: 'POST',
          keepalive: true,
          type: 'application/json',
          body: {
            localDate: '2026-11-28',
            attempts: [expect.objectContaining({ wordKey: 'apple' })],
          },
        },
        {
          url: '/api/practice/sessions/7',
          method: 'PATCH',
          keepalive: true,
          type: 'application/json',
          body: { localDate: '2026-11-28', completedItems: 1, activeMsDelta: 4_000 },
        },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a reopened session first sends what an earlier visit left (sendStoredAttempts)', async () => {
    localStorage.setItem(
      STORED,
      JSON.stringify([
        { localDate: '2026-11-27', attempt: { ...attempt('apple'), clientId: 'a' } },
        { localDate: '2026-11-28', attempt: { ...attempt('river'), clientId: 'b' } },
        { localDate: 'broken' },
      ]),
    );
    await sendStoredAttempts(7);
    expect(postAttempts.mock.calls.map(([id, batch]) => [id, batch.localDate])).toEqual([
      [7, '2026-11-27'],
      [7, '2026-11-28'],
    ]);
    expect(stored()).toBeNull();
  });
});
