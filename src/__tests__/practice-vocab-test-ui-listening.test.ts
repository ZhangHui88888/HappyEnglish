import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { nextTick } from 'vue';
import VocabTestSessionView from 'src/pages/practice-session/vocab-test/VocabTestSessionView.vue';
import { vocabTestRunKey } from 'src/pages/practice-session/vocab-test/vocab-test-run';
import type { SpeechResult } from 'src/composables/practice/sessions/useSpeechPlayer';
import type { VocabTestKind, VocabTestRun } from 'src/models/practice-plan';
import type * as ApiClient from 'src/services/api-client';
import { apiRequest } from 'src/services/api-client';
import { practiceSpeechUrl } from 'src/services/practice-api';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { releaseRun } from 'src/services/practice/shared/active-runs';
import { useReaderStore } from 'src/stores/reader';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

const player = vi.hoisted(() => ({
  play: vi.fn<(url: string) => Promise<SpeechResult>>(),
  stop: vi.fn<() => void>(),
  prefetch: vi.fn<(urls: string[]) => void>(),
  isPlaying: { value: false },
  lastErrorCode: { value: '' },
}));

vi.mock('src/composables/practice/sessions/useSpeechPlayer', () => ({
  useSpeechPlayer: () => player,
}));
// Only the speech service health check goes through `apiRequest` directly; `ApiError` stays real.
vi.mock('src/services/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  apiRequest: vi.fn(),
}));
vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const getTest = vi.mocked(PracticePlanApi.getVocabTest);
const health = vi.mocked(apiRequest);

const TEST_ID = 7;

function runOf(kind: VocabTestKind): VocabTestRun {
  return {
    test: {
      id: TEST_ID,
      kind,
      localDate: '2026-11-28',
      startedAt: '2026-11-28T08:00:00.000Z',
      questionCount: 4,
      correctCount: 0,
      bands: [],
    },
    questions: ['optimism', 'troupe', 'learn', 'harbor'].map((headword, index) => ({
      id: index + 1,
      headword,
      options: ['乐观', '剧团', '学习', '港口'],
    })),
  };
}

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function mount(): MountedPractice {
  const entry = mountPractice(VocabTestSessionView, {
    route: { path: '/practice/session/vocab-test', query: { test: String(TEST_ID) } },
  });
  mounted.push(entry);
  return entry;
}

const text = (element: Element | null | undefined) => element?.textContent?.trim() ?? '';
const playButton = (host: HTMLElement) =>
  host.querySelector<HTMLButtonElement>('.vocab-test-listen__play');
const urls = () => player.play.mock.calls.map(([url]) => url);

async function press(key: string, code = key): Promise<void> {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true }));
  await nextTick();
  await flushPromises();
}

beforeEach(() => {
  vi.resetAllMocks();
  player.lastErrorCode.value = '';
  player.play.mockResolvedValue('ended');
  health.mockResolvedValue({ ok: true });
  vi.mocked(practiceSpeechUrl).mockImplementation((text, accent) => `speech:${accent}:${text}`);
  warn = vi.spyOn(console, 'warn');
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  releaseRun(vocabTestRunKey(TEST_ID));
  await flushPromises();
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('VocabTestSessionView – listening', () => {
  it('plays the word instead of showing it, fetches the next words ahead and replays', async () => {
    getTest.mockResolvedValue(runOf('listening'));
    const { host } = mount();
    await flushPromises();

    expect(text(host.querySelector('h1'))).toBe('Listening vocabulary');
    expect(host.querySelector('.vocab-test-session__word')).toBeNull();
    expect(host.textContent).not.toContain('optimism');
    expect(text(host.querySelector('.vocab-test-listen__instruction'))).toBe(
      'Listen to the word. What does it mean?',
    );
    expect(urls()).toEqual(['speech:en-GB:optimism']);
    expect(player.prefetch).toHaveBeenCalledWith([
      'speech:en-GB:troupe',
      'speech:en-GB:learn',
      'speech:en-GB:harbor',
    ]);

    playButton(host)?.click();
    await press('Tab');
    expect(urls()).toEqual([
      'speech:en-GB:optimism',
      'speech:en-GB:optimism',
      'speech:en-GB:optimism',
    ]);

    await press('1', 'Digit1');
    expect(urls().at(-1)).toBe('speech:en-GB:troupe');
    expect(health).toHaveBeenCalledOnce();
    expect(health).toHaveBeenCalledWith('/tts/health');
  });

  it('uses the reader’s pronunciation accent', async () => {
    useReaderStore().wordPronunciation = 'en-US';
    getTest.mockResolvedValue(runOf('listening'));
    mount();
    await flushPromises();

    expect(practiceSpeechUrl).toHaveBeenCalledWith('optimism', 'en-US');
    expect(urls()).toEqual(['speech:en-US:optimism']);
  });

  it('turns a refused autoplay into a tap that plays the word', async () => {
    player.play.mockResolvedValueOnce('blocked');
    getTest.mockResolvedValue(runOf('listening'));
    const { host } = mount();
    await flushPromises();

    const unlock = host.querySelector<HTMLButtonElement>('.vocab-test-listen__unlock');
    expect(text(unlock)).toBe('Click or tap to enable sound');
    expect(playButton(host)).toBeNull();
    unlock?.click();
    await flushPromises();
    expect(player.play).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.vocab-test-listen__unlock')).toBeNull();
    expect(playButton(host)).not.toBeNull();
  });

  it('explains a failed play and retries it; the options stay usable', async () => {
    player.play.mockImplementationOnce(() => {
      player.lastErrorCode.value = 'tts_unavailable';
      return Promise.resolve('error');
    });
    getTest.mockResolvedValue(runOf('listening'));
    const { host } = mount();
    await flushPromises();

    const alert = host.querySelector('.vocab-test-listen__error');
    expect(text(alert)).toContain('The audio could not be played.');
    expect(text(alert)).toContain('The speech service (Kokoro TTS) is not running');
    [...(alert?.querySelectorAll('button') ?? [])]
      .find((button) => text(button) === 'Retry')
      ?.click();
    await flushPromises();
    expect(player.play).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.vocab-test-listen__error')).toBeNull();

    await press('5', 'Digit5');
    expect(text(host.querySelector('.vocab-test-question__position'))).toBe('Question 2 of 4');
  });

  it('suggests the reading test when the speech service is down', async () => {
    health.mockResolvedValue({ ok: false, endpoint: 'http://127.0.0.1:8880' });
    getTest.mockResolvedValue(runOf('listening'));
    const { host } = mount();
    await flushPromises();

    expect(text(host.querySelector('.vocab-test-listen__banner'))).toContain(
      'You can take the reading vocabulary test instead: it needs no audio.',
    );
  });

  it('does not replay a word when the view is mounted again', async () => {
    getTest.mockResolvedValue(runOf('listening'));
    const first = mount();
    await flushPromises();
    expect(player.play).toHaveBeenCalledOnce();
    first.unmount();

    // A window resize re-creates the view; the run (and what it already played) stays.
    const { host } = mount();
    await flushPromises();
    expect(player.play).toHaveBeenCalledOnce();
    expect(getTest).toHaveBeenCalledOnce();
    expect(playButton(host)).not.toBeNull();
  });

  it('neither plays nor checks the speech service for a reading test', async () => {
    getTest.mockResolvedValue(runOf('reading'));
    const { host } = mount();
    await flushPromises();

    await press('Tab');
    expect(text(host.querySelector('.vocab-test-session__word'))).toBe('optimism');
    expect(host.querySelector('.vocab-test-listen__play')).toBeNull();
    expect(player.play).not.toHaveBeenCalled();
    expect(health).not.toHaveBeenCalled();
  });
});
