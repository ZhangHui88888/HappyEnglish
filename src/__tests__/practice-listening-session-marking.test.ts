import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import ListeningSessionView from 'src/pages/practice-session/listening/ListeningSessionView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { hasRun } from 'src/services/practice/shared/active-runs';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';
import { toLocalDate } from 'src/utils/practice-dates';
import { makeSession } from './practice-fixtures';
import {
  MATERIAL_ID,
  fakeHealthFetch,
  makeListeningSentence,
  makeMaterialDetail,
  pressKey,
  releaseListeningRuns,
  resetSpeech,
  speech,
} from './practice-listening-session-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
vi.mock('src/services/learning-api');
vi.mock('src/composables/practice/sessions/useSpeechPlayer', async () => ({
  useSpeechPlayer: (await import('./practice-listening-session-fixtures')).fakeUseSpeechPlayer,
}));
vi.mock('src/components/novel/WordCardPopover.vue', async () => ({
  default: (await import('./practice-listening-session-fixtures')).WordCardStub,
}));

const MARKING_KEY = `listening:${MATERIAL_ID}:marking`;
let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

async function open(query: Record<string, string> = {}): Promise<HTMLElement> {
  mounted = mountPractice(ListeningSessionView, {
    route: {
      path: '/practice/session/listening',
      query: { material: String(MATERIAL_ID), mode: 'marking', ...query },
    },
  });
  await flushPromises();
  await flushPromises();
  return mounted.host;
}

const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';

function buttonByText(host: HTMLElement, label: string): HTMLButtonElement {
  const button = Array.from(host.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.includes(label),
  );
  if (!button) throw new Error(`No button "${label}"`);
  return button;
}

function intlifyWarnings(): string[] {
  return warn.mock.calls
    .map((call) => call.map(String).join(' '))
    .filter((line) => line.includes('[intlify]'));
}

beforeEach(() => {
  resetSpeech();
  warn = vi.spyOn(console, 'warn');
  vi.spyOn(globalThis, 'fetch').mockImplementation(fakeHealthFetch());
  vi.mocked(PracticeListeningApi.sentenceAudioUrl).mockImplementation(
    (id, accent) => `/audio/${id}?accent=${accent}`,
  );
  vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({ material: makeMaterialDetail() });
  vi.mocked(PracticeListeningApi.rateSentence).mockImplementation((id, rating) =>
    Promise.resolve({ sentence: makeListeningSentence(id - 100, { rating }) }),
  );
  vi.mocked(PracticeApi.startActivitySession).mockResolvedValue({
    session: makeSession({ kind: 'listening', mode: 'marking' }),
  });
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  releaseListeningRuns();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('listening session: marking', () => {
  it('resumes at the first unrated sentence, rates with a key and reveals the text', async () => {
    const material = makeMaterialDetail();
    material.sentences[0] = makeListeningSentence(1, { rating: 'understood' });
    vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({ material });
    const host = await open();

    expect(PracticeListeningApi.getMaterial).toHaveBeenCalledWith(MATERIAL_ID);
    expect(text(host)).toContain('Sentence 2');
    expect(text(host)).toContain('Chapter One · Marking');
    expect(text(host)).not.toContain('The wind was cold outside.');
    expect(speech.plays.map((play) => play.url)).toEqual(['/audio/102?accent=en-GB']);
    expect(speech.prefetch).toHaveBeenLastCalledWith([
      '/audio/103?accent=en-GB',
      '/audio/104?accent=en-GB',
    ]);

    pressKey('2');
    await flushPromises();

    expect(PracticeListeningApi.rateSentence).toHaveBeenCalledWith(102, 'fuzzy');
    const words = Array.from(host.querySelectorAll('.practice-lookup-text__word'));
    expect(words.map((word) => word.textContent?.trim())).toEqual([
      'The',
      'wind',
      'was',
      'cold',
      'outside',
    ]);
    expect(
      host.querySelector('.listening-ratings__card--fuzzy')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(text(host)).not.toContain('第 1 段原文。');

    buttonByText(host, 'Show source text').click();
    await flushPromises();
    expect(text(host)).toContain('第 1 段原文。');
    expect(usePracticePreferencesStore().preferences.listening.showSource).toBe(true);

    pressKey('Enter');
    await flushPromises();
    expect(text(host)).toContain('Sentence 3');
    expect(speech.plays.at(-1)?.url).toBe('/audio/103?accent=en-GB');
    expect(intlifyWarnings()).toEqual([]);
  });

  it('replays with Tab and plays slowly with Alt at the listening rates', async () => {
    usePracticePreferencesStore().update('listening', { playRate: 1.2, slowRate: 0.6 });
    await open();
    expect(speech.plays[0]?.rate).toBe(1.2);

    pressKey('Tab');
    pressKey('Alt');

    expect(speech.plays.map((play) => play.rate)).toEqual([1.2, 1.2, 0.6]);
    expect(speech.plays.every((play) => play.url === '/audio/101?accent=en-GB')).toBe(true);
  });

  it('does not auto-play when the preference is off', async () => {
    usePracticePreferencesStore().update('listening', { autoPlay: false });
    const host = await open();

    expect(speech.plays).toEqual([]);
    buttonByText(host, 'Replay').click();
    expect(speech.plays).toHaveLength(1);
  });

  it('waits for a rating before Enter moves on and shows a failed rating inline', async () => {
    vi.mocked(PracticeListeningApi.rateSentence).mockRejectedValueOnce(
      new ApiError('missing', 404, 'sentence_not_found'),
    );
    const host = await open();

    pressKey('Enter');
    await flushPromises();
    expect(text(host)).toContain('Sentence 1');

    pressKey('1');
    await flushPromises();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'This sentence could not be found',
    );
    expect(host.querySelector('.listening-reveal')).toBeNull();

    pressKey('1');
    await flushPromises();
    expect(PracticeListeningApi.rateSentence).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.listening-reveal')).not.toBeNull();
  });

  it('starts at the sentence given by `from`', async () => {
    const host = await open({ from: '3' });
    expect(text(host)).toContain('Sentence 3');
    expect(speech.plays[0]?.url).toBe('/audio/103?accent=en-GB');
  });

  it('shows the report at the end and stores the run as an activity session', async () => {
    vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({
      material: makeMaterialDetail(2),
    });
    const host = await open();

    pressKey('1');
    await flushPromises();
    pressKey('Enter');
    await flushPromises();
    pressKey('3');
    await flushPromises();
    pressKey('Enter');
    await flushPromises();

    expect(text(host)).toContain('You reached the end of this session.');
    const tiles = Array.from(host.querySelectorAll('.listening-report__tile dd')).map((tile) =>
      tile.textContent?.trim(),
    );
    expect(tiles).toEqual(['1', '0', '1', '0', 'No dictation yet']);
    expect(host.querySelector('.listening-review')?.textContent).toContain(
      'The wind was cold outside.',
    );
    expect(PracticeApi.startActivitySession).toHaveBeenCalledTimes(1);
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith({
      kind: 'listening',
      mode: 'marking',
      title: 'Chapter One',
      localDate: toLocalDate(),
      materialId: MATERIAL_ID,
      totalItems: 2,
      completedItems: 2,
      activeMs: expect.any(Number) as number,
      isCompleted: true,
      meta: { scope: 'all', understood: 1, fuzzy: 0, lost: 1, dictated: 0 },
    });

    const router = mounted?.router;
    if (!router) throw new Error('Not mounted');
    const replace = vi.spyOn(router, 'replace');
    buttonByText(host, 'Practice these again').click();
    await flushPromises();
    const review = `/practice/session/listening?material=${MATERIAL_ID}&mode=marking&scope=review`;
    expect(replace).toHaveBeenCalledWith(review);
    expect(mounted?.push).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe(review);
    expect(PracticeApi.startActivitySession).toHaveBeenCalledTimes(1);
    expect(intlifyWarnings()).toEqual([]);
  });

  it('starts a review again in place, because its URL would not change', async () => {
    const material = makeMaterialDetail(2);
    material.sentences[1] = makeListeningSentence(2, { rating: 'lost' });
    vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({ material });
    const host = await open({ scope: 'review' });
    expect(text(host)).toContain('Sentence 2');

    pressKey('3');
    await flushPromises();
    pressKey('Enter');
    await flushPromises();
    const router = mounted?.router;
    if (!router) throw new Error('Not mounted');
    const replace = vi.spyOn(router, 'replace');
    buttonByText(host, 'Practice these again').click();
    await flushPromises();
    await flushPromises();

    expect(replace).not.toHaveBeenCalled();
    expect(mounted?.push).not.toHaveBeenCalled();
    expect(PracticeListeningApi.getMaterial).toHaveBeenCalledTimes(2);
    expect(text(host)).toContain('Sentence 2');
    expect(text(host)).not.toContain('You reached the end of this session.');
    expect(hasRun(MARKING_KEY)).toBe(true);
  });

  it('opens the report from the toolbar and continues', async () => {
    const host = await open();

    host.querySelector<HTMLButtonElement>('[aria-label="Report"]')?.click();
    await flushPromises();
    expect(text(host)).toContain('Fuzzy, lost and imperfect sentences');
    expect(text(host)).toContain('Nothing left to review. Well done!');
    expect(buttonByText(host, 'Practice these again').disabled).toBe(true);
    expect(speech.stop).toHaveBeenCalled();

    buttonByText(host, 'Continue').click();
    await flushPromises();
    expect(text(host)).toContain('Sentence 1');
  });

  it('keeps the cursor when the view is created again on the same URL', async () => {
    let host = await open();
    pressKey('1');
    await flushPromises();
    pressKey('Enter');
    await flushPromises();
    expect(text(host)).toContain('Sentence 2');

    mounted?.unmount();
    expect(hasRun(MARKING_KEY)).toBe(true);
    host = await open();

    expect(text(host)).toContain('Sentence 2');
    expect(PracticeListeningApi.getMaterial).toHaveBeenCalledTimes(1);
  });

  it('stores an unfinished run when the learner exits', async () => {
    const host = await open();
    pressKey('2');
    await flushPromises();

    host.querySelector<HTMLButtonElement>('[aria-label="Exit"]')?.click();
    await flushPromises();

    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'marking', completedItems: 1, isCompleted: false }),
    );
    expect(hasRun(MARKING_KEY)).toBe(false);
    expect(mounted?.router.currentRoute.value.fullPath).toBe('/practice/listening');
  });

  it('stores the unfinished run with a request that outlives the page on reload or close', async () => {
    vi.mocked(PracticeListeningApi.storeActivityOnUnload).mockResolvedValue({
      session: makeSession({ kind: 'listening', mode: 'marking' }),
    });
    await open();
    pressKey('2');
    await flushPromises();

    window.dispatchEvent(new Event('pagehide'));
    await flushPromises();

    expect(PracticeListeningApi.storeActivityOnUnload).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'listening',
        mode: 'marking',
        completedItems: 1,
        isCompleted: false,
      }),
    );
    expect(PracticeApi.startActivitySession).not.toHaveBeenCalled();

    // Back from the back-forward cache, the run goes on and records what follows separately.
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    pressKey('Enter');
    await flushPromises();
    pressKey('1');
    await flushPromises();
    await mounted?.router.push('/practice');
    await flushPromises();
    expect(PracticeApi.startActivitySession).toHaveBeenCalledTimes(1);
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith(
      expect.objectContaining({ completedItems: 1, isCompleted: false }),
    );
  });

  it('leaves the run when the learner navigates away from its URL', async () => {
    await open();
    pressKey('3');
    await flushPromises();

    await mounted?.router.push('/practice');
    await flushPromises();

    expect(hasRun(MARKING_KEY)).toBe(false);
    expect(speech.stop).toHaveBeenCalled();
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith(
      expect.objectContaining({ completedItems: 1, isCompleted: false }),
    );
  });

  it('keeps the run when its view comes back late on the same URL (window resize)', async () => {
    let host = await open();
    pressKey('1');
    await flushPromises();
    pressKey('Enter');
    await flushPromises();
    const plays = speech.plays.length;

    // A layout switch may re-create the view several tasks later (async components).
    mounted?.unmount();
    await new Promise((resolve) => {
      setTimeout(resolve, 60);
    });
    expect(hasRun(MARKING_KEY)).toBe(true);
    host = await open();

    expect(text(host)).toContain('Sentence 2');
    expect(speech.plays).toHaveLength(plays);
    expect(PracticeListeningApi.getMaterial).toHaveBeenCalledTimes(1);
    expect(PracticeApi.startActivitySession).not.toHaveBeenCalled();
  });

  it('switches the mode of the material from the toolbar menu', async () => {
    const host = await open();
    const router = mounted?.router;
    if (!router) throw new Error('Not mounted');
    const replace = vi.spyOn(router, 'replace');
    pressKey('1');
    await flushPromises();

    host.querySelector<HTMLButtonElement>('[aria-label="Mode"]')?.click();
    await flushPromises();
    const item = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find((entry) =>
      entry.textContent?.includes('Sentence dictation'),
    );
    item?.querySelector<HTMLElement>('a, .p-menu-item-content')?.click();
    await flushPromises();

    // Replace: ✕ in the new mode leaves the session instead of going back to marking.
    expect(replace).toHaveBeenCalledWith(
      `/practice/session/listening?material=${MATERIAL_ID}&mode=dictation`,
    );
    expect(mounted?.push).not.toHaveBeenCalled();
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'marking', isCompleted: false }),
    );
    expect(hasRun(MARKING_KEY)).toBe(false);
  });

  it('changes auto-play and the accent in the listening options', async () => {
    const host = await open();

    host.querySelector<HTMLButtonElement>('[aria-label="Listening options"]')?.click();
    await flushPromises();
    document.body.querySelector<HTMLInputElement>('[role="switch"]')?.click();
    await flushPromises();
    expect(usePracticePreferencesStore().preferences.listening.autoPlay).toBe(false);

    const american = Array.from(document.body.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'American',
    );
    american?.click();
    await flushPromises();
    expect(useReaderStore().wordPronunciation).toBe('en-US');

    pressKey('Tab');
    expect(speech.plays.at(-1)?.url).toBe('/audio/101?accent=en-US');
  });

  it('closes the listening options with Escape from a speed select and returns the focus', async () => {
    const host = await open();
    const cog = host.querySelector<HTMLButtonElement>('[aria-label="Listening options"]');
    cog?.click();
    await flushPromises();
    const speed = document.body.querySelector<HTMLElement>('.listening-options [role="combobox"]');
    expect(speed).not.toBeNull();
    speed?.focus();

    // PrimeVue's Select stops every Escape it gets; the popover must close all the same.
    speed?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(document.activeElement).toBe(cog);
    // The popover leaves with its transition (a frame later).
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(document.body.querySelector('.listening-options')).toBeNull();
  });

  it('shows loading, then a failed load with retry', async () => {
    let fail: (reason: unknown) => void = () => undefined;
    vi.mocked(PracticeListeningApi.getMaterial).mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    mounted = mountPractice(ListeningSessionView, {
      route: { path: '/practice/session/listening', query: { material: '45', mode: 'marking' } },
    });
    await flushPromises();
    expect(text(mounted.host)).toContain('Loading…');

    fail(new ApiError('down', 0, 'network'));
    await flushPromises();
    expect(text(mounted.host)).toContain('Cannot reach the server');

    buttonByText(mounted.host, 'Retry').click();
    await flushPromises();
    await flushPromises();
    expect(PracticeListeningApi.getMaterial).toHaveBeenCalledTimes(2);
    expect(text(mounted.host)).toContain('Sentence 1');
  });

  it('offers no retry for a material that does not exist, only the way back', async () => {
    vi.mocked(PracticeListeningApi.getMaterial).mockRejectedValue(
      new ApiError('gone', 404, 'material_not_found'),
    );
    const host = await open();

    expect(text(host)).toContain('This listening material could not be found.');
    expect(
      Array.from(host.querySelectorAll('button')).map((button) => button.textContent),
    ).not.toContain(expect.stringContaining('Retry'));
    buttonByText(host, 'Back to intensive listening').click();
    expect(mounted?.push).toHaveBeenCalledWith('/practice/listening');
  });

  it('explains an invalid link and leads back to the listening page', async () => {
    mounted = mountPractice(ListeningSessionView, {
      route: { path: '/practice/session/listening', query: { mode: 'marking' } },
    });
    await flushPromises();

    expect(text(mounted.host)).toContain('This listening material could not be found.');
    expect(text(mounted.host)).not.toContain('Retry');
    expect(PracticeListeningApi.getMaterial).not.toHaveBeenCalled();
    buttonByText(mounted.host, 'Back to intensive listening').click();
    expect(mounted.push).toHaveBeenCalledWith('/practice/listening');
    expect(intlifyWarnings()).toEqual([]);
  });

  it('says so when a review has nothing to practise', async () => {
    const host = await open({ scope: 'review' });
    expect(text(host)).toContain('Nothing to review: no sentence is rated fuzzy or lost');
    expect(text(host)).toContain('Chapter One · Marking · Review');
    expect(speech.plays).toEqual([]);
  });

  it('covers the stage with "tap to enable sound" when autoplay is refused', async () => {
    speech.mode = 'blocked';
    const host = await open();
    const overlay = host.querySelector<HTMLButtonElement>('.listening-audio-notice__overlay');
    expect(overlay?.textContent).toContain('Click or tap to enable sound');

    speech.mode = 'ended';
    overlay?.click();
    await flushPromises();
    expect(speech.plays).toHaveLength(2);
    expect(host.querySelector('.listening-audio-notice__overlay')).toBeNull();
  });

  it('explains a failed sentence audio and lets the learner skip it', async () => {
    speech.mode = 'error';
    const host = await open();
    expect(text(host)).toContain('The audio could not be played.');
    expect(text(host)).toContain('The speech service (Kokoro TTS) is not running');

    buttonByText(host, 'Skip').click();
    await flushPromises();
    expect(text(host)).toContain('Sentence 2');
    expect(PracticeListeningApi.rateSentence).not.toHaveBeenCalled();
  });

  it('warns when the speech service reports that it is down', async () => {
    vi.mocked(globalThis.fetch).mockImplementation(fakeHealthFetch(false));
    const host = await open();
    expect(host.querySelector('.listening-content__banner')?.textContent).toContain(
      'The speech service (Kokoro TTS) is not running',
    );
  });
});
