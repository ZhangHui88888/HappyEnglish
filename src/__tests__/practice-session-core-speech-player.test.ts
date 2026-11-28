import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, type EffectScope } from 'vue';
import {
  useSpeechPlayer,
  type SpeechPlayer,
  type SpeechResult,
} from 'src/composables/practice/sessions/useSpeechPlayer';
import { flushPromises } from './practice-test-utils';

/** A stand-in for HTMLAudioElement: `play()` answers with `nextPlay`, events are dispatched. */
class FakeAudio extends EventTarget {
  private source = '';
  currentTime = 0;
  defaultPlaybackRate = 1;
  playbackRate = 1;
  paused = true;
  srcAssignments = 0;
  loads = 0;
  plays: Array<{ src: string; rate: number; defaultRate: number; time: number }> = [];
  nextPlay: () => Promise<void> = () => Promise.resolve();

  get src(): string {
    return this.source;
  }

  /** Like Chromium: assigning a source resets the rate to the default rate. */
  set src(value: string) {
    this.source = value;
    this.srcAssignments += 1;
    this.playbackRate = this.defaultPlaybackRate;
  }

  play(): Promise<void> {
    this.paused = false;
    this.plays.push({
      src: this.source,
      rate: this.playbackRate,
      defaultRate: this.defaultPlaybackRate,
      time: this.currentTime,
    });
    return this.nextPlay();
  }

  pause(): void {
    this.paused = true;
  }

  load(): void {
    this.loads += 1;
  }

  removeAttribute(name: string): void {
    if (name === 'src') this.source = '';
  }

  end(): void {
    this.paused = true;
    this.dispatchEvent(new Event('ended'));
  }
}

const rejection = (name: string) => () => Promise.reject(new DOMException('refused', name));

let scope: EffectScope | undefined;
let audio: FakeAudio;
let created: number;

function createPlayer(): SpeechPlayer {
  scope = effectScope(true);
  const player = scope.run(() =>
    useSpeechPlayer({
      createAudio: () => {
        created += 1;
        return audio as unknown as HTMLAudioElement;
      },
    }),
  );
  if (!player) throw new Error('player not created');
  return player;
}

const jsonResponse = (body: unknown, status = 502) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  audio = new FakeAudio();
  created = 0;
});

afterEach(() => {
  scope?.stop();
  scope = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useSpeechPlayer', () => {
  it('assigns the source before the rates and resolves "ended" after the play', async () => {
    const player = createPlayer();
    expect(created).toBe(0);
    const result = player.play('/audio/apple', { rate: 0.75 });
    expect(player.isPlaying.value).toBe(true);
    expect(audio.plays).toEqual([{ src: '/audio/apple', rate: 0.75, defaultRate: 0.75, time: 0 }]);
    await flushPromises();
    audio.end();
    await expect(result).resolves.toBe('ended');
    expect(player.isPlaying.value).toBe(false);
    expect(player.lastErrorCode.value).toBe('');
  });

  it('repeats on the same element from the start, with the gap in between', async () => {
    vi.useFakeTimers();
    const player = createPlayer();
    const results: SpeechResult[] = [];
    void player
      .play('/audio/river', { rate: 1.25, times: 3, gapMs: 300 })
      .then((r) => results.push(r));
    audio.currentTime = 1.4;
    audio.end();
    await vi.advanceTimersByTimeAsync(299);
    expect(audio.plays).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(audio.plays).toHaveLength(2);
    expect(audio.plays[1]).toMatchObject({ time: 0, rate: 1.25 });
    audio.end();
    await vi.advanceTimersByTimeAsync(300);
    audio.end();
    await vi.advanceTimersByTimeAsync(0);
    expect(results).toEqual(['ended']);
    expect(audio.plays).toHaveLength(3);
    expect(audio.srcAssignments).toBe(1);
    expect(player.isPlaying.value).toBe(false);
  });

  it('keeps one element for all plays of a player', async () => {
    const player = createPlayer();
    void player.play('/a');
    void player.play('/b');
    await flushPromises();
    expect(created).toBe(1);
  });

  it('reports a refused autoplay as "blocked" and an aborted play as "cancelled"', async () => {
    const player = createPlayer();
    audio.nextPlay = rejection('NotAllowedError');
    await expect(player.play('/a')).resolves.toBe('blocked');
    audio.nextPlay = rejection('AbortError');
    await expect(player.play('/a')).resolves.toBe('cancelled');
    expect(player.isPlaying.value).toBe(false);
  });

  it('reads the error code with one request when the audio cannot be played', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({ error: '语音服务不可用', code: 'validation_failed' }));
    const player = createPlayer();
    audio.nextPlay = rejection('NotSupportedError');
    const result = player.play('/api/practice/speech?text=x');
    audio.dispatchEvent(new Event('error'));
    await expect(result).resolves.toBe('error');
    expect(player.lastErrorCode.value).toBe('validation_failed');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/practice/speech?text=x');

    audio.nextPlay = () => Promise.resolve();
    void player.play('/next');
    expect(player.lastErrorCode.value).toBe('');
  });

  it('falls back to tts_unavailable when an error answer has no known code', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ error: '词不合法' }, 400))
      .mockResolvedValueOnce(new Response('not json', { status: 502 }));
    const player = createPlayer();
    audio.nextPlay = rejection('NotSupportedError');
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await expect(player.play('/a')).resolves.toBe('error');
      expect(player.lastErrorCode.value).toBe('tts_unavailable');
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports unknown when the audio itself arrives, network when nothing answers', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'audio/mpeg' } }),
      )
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const player = createPlayer();
    audio.nextPlay = rejection('NotSupportedError');
    await expect(player.play('/a')).resolves.toBe('error');
    expect(player.lastErrorCode.value).toBe('unknown');
    await expect(player.play('/a')).resolves.toBe('error');
    expect(player.lastErrorCode.value).toBe('network');
  });

  it('cancels the running play when a new one starts', async () => {
    const player = createPlayer();
    let rejectFirst: (reason: unknown) => void = () => undefined;
    audio.nextPlay = () =>
      new Promise((_resolve, reject) => {
        rejectFirst = reject;
      });
    const first = player.play('/first');
    audio.nextPlay = () => Promise.resolve();
    const second = player.play('/second');
    await expect(first).resolves.toBe('cancelled');
    // The late AbortError of the first play must not touch the second one.
    rejectFirst(new DOMException('aborted', 'AbortError'));
    await flushPromises();
    expect(player.isPlaying.value).toBe(true);
    audio.end();
    await expect(second).resolves.toBe('ended');
  });

  it('stops playing, also between two repeats', async () => {
    vi.useFakeTimers();
    const player = createPlayer();
    const first = player.play('/a');
    player.stop();
    await expect(first).resolves.toBe('cancelled');
    expect(audio.paused).toBe(true);

    const repeated = player.play('/a', { times: 2, gapMs: 100 });
    audio.end();
    player.stop();
    await vi.advanceTimersByTimeAsync(200);
    await expect(repeated).resolves.toBe('cancelled');
    expect(audio.plays).toHaveLength(2);
  });

  it('cancels a pending error-code request when stopped', async () => {
    let signal: AbortSignal | undefined;
    vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
      signal = init?.signal ?? undefined;
      return new Promise(() => undefined);
    });
    const player = createPlayer();
    audio.nextPlay = rejection('NotSupportedError');
    const result = player.play('/a');
    await flushPromises();
    player.stop();
    await expect(result).resolves.toBe('cancelled');
    expect(signal?.aborted).toBe(true);
    expect(player.lastErrorCode.value).toBe('');
  });

  it('uses the defaults for missing or unusable options', async () => {
    const player = createPlayer();
    void player.play('/a', { rate: Number.NaN, times: 0, gapMs: -5 });
    await flushPromises();
    expect(audio.plays[0]).toMatchObject({ rate: 1, defaultRate: 1 });
    audio.end();
    await flushPromises();
    expect(player.isPlaying.value).toBe(false);
  });

  it('cleans up the element when its scope ends', async () => {
    const player = createPlayer();
    const result = player.play('/a');
    scope?.stop();
    await expect(result).resolves.toBe('cancelled');
    expect(audio.src).toBe('');
    expect(audio.loads).toBe(1);
    expect(() => audio.end()).not.toThrow();
  });
});

describe('useSpeechPlayer prefetch', () => {
  it('downloads at most the next three, one after another', async () => {
    const pending: Array<() => void> = [];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          pending.push(() => resolve(new Response(new Uint8Array([1, 2]))));
        }),
    );
    const player = createPlayer();
    player.prefetch(['/1', '/2', '/3', '/4']);
    await flushPromises();
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual(['/1']);
    pending.shift()?.();
    await flushPromises();
    pending.shift()?.();
    await flushPromises();
    pending.shift()?.();
    await flushPromises();
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual(['/1', '/2', '/3']);

    player.prefetch(['/2', '/3', '/5']);
    await flushPromises();
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual(['/1', '/2', '/3', '/5']);
  });

  it('is aborted by stop and replaced by a newer prefetch', async () => {
    const signals: AbortSignal[] = [];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
      if (init?.signal) signals.push(init.signal);
      return new Promise(() => undefined);
    });
    const player = createPlayer();
    player.prefetch(['/1', '/2']);
    player.prefetch(['/3']);
    expect(signals[0]?.aborted).toBe(true);
    player.stop();
    expect(signals[1]?.aborted).toBe(true);
    await flushPromises();
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual(['/1', '/3']);
  });

  it('tries a failed prefetch again next time', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 502 }))
      .mockResolvedValue(new Response(new Uint8Array([1])));
    const player = createPlayer();
    player.prefetch(['/1']);
    await flushPromises();
    player.prefetch(['/1']);
    await flushPromises();
    player.prefetch(['/1']);
    await flushPromises();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('useSpeechPlayer after its scope ended', () => {
  it('neither plays nor creates an element nor prefetches any more', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(''));
    const player = createPlayer();
    scope?.stop();
    await expect(player.play('/late')).resolves.toBe('cancelled');
    player.prefetch(['/1', '/2']);
    await flushPromises();
    expect(created).toBe(0);
    expect(audio.src).toBe('');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
