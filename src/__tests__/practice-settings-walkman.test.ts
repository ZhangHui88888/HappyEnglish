import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { useRoute } from 'vue-router';
import { resetOverlayCloseStackForTests } from 'src/composables/useOverlayCloseStack';
import type { WordSessionState } from 'src/models/practice';
import WalkmanView from 'src/pages/practice-session/words/walkman/WalkmanView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi, practiceSpeechUrl } from 'src/services/practice-api';
import { hasRun, releaseRun } from 'src/services/practice/shared/active-runs';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { toLocalDate } from 'src/utils/practice-dates';
import { makeLearnerState, makeSession, makeWordSessionState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

type SpeechResult = 'ended' | 'cancelled' | 'blocked' | 'error';

/** A speech player whose plays end only when the test says so. */
const speech = vi.hoisted(() => ({
  play: vi.fn(),
  stop: vi.fn(),
  prefetch: vi.fn(),
  pending: [] as Array<(result: SpeechResult) => void>,
  errorCode: '',
}));

vi.mock('src/composables/practice/sessions/useSpeechPlayer', async () => {
  const { ref } = await import('vue');
  return {
    useSpeechPlayer: () => ({
      play: speech.play,
      stop: speech.stop,
      prefetch: speech.prefetch,
      isPlaying: ref(false),
      lastErrorCode: {
        get value() {
          return speech.errorCode;
        },
      },
    }),
  };
});

/** jsdom has no ResizeObserver; the settings dialog's tab list observes its ink bar with one. */
class ResizeObserverStub {
  observe = (): void => undefined;
  unobserve = (): void => undefined;
  disconnect = (): void => undefined;
}

const RUN_KEY = 'walkman:1';
const SESSION_ROUTE = { path: '/practice/session/words', query: { session: '1' } };

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;
let fetchSpy: MockInstance<typeof fetch>;

function settlePending(result: SpeechResult): void {
  speech.pending.splice(0).forEach((resolve) => resolve(result));
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  vi.useFakeTimers();
  warn = vi.spyOn(console, 'warn');
  speech.pending.length = 0;
  speech.errorCode = '';
  speech.play.mockReset().mockImplementation(() => {
    settlePending('cancelled');
    return new Promise<SpeechResult>((resolve) => speech.pending.push(resolve));
  });
  speech.stop.mockReset().mockImplementation(() => settlePending('cancelled'));
  speech.prefetch.mockReset();
  vi.mocked(practiceSpeechUrl).mockImplementation((text, accent) => `/speech/${accent}/${text}`);
  vi.mocked(PracticeApi.patchSession).mockReset().mockResolvedValue({ session: makeSession() });
  vi.mocked(PracticeApi.setFavorite)
    .mockReset()
    .mockImplementation((input) =>
      Promise.resolve({
        state: makeLearnerState({ wordKey: input.wordKey ?? '', isFavorite: input.favorite }),
      }),
    );
  fetchSpy = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ ok: true }))));
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  releaseRun(RUN_KEY);
  // Real timers first: the global setup's IndexedDB reset hangs under fake ones.
  vi.useRealTimers();
  await flushPromises();
  resetOverlayCloseStackForTests();
  const warnings = warn.mock.calls.map((call) => String(call[0]));
  vi.restoreAllMocks();
  expect(warnings).toEqual([]);
});

function walkmanState(overrides: Partial<WordSessionState['session']> = {}): WordSessionState {
  return makeWordSessionState(3, {
    session: makeSession({ mode: 'walkman', totalItems: 3, ...overrides }),
  });
}

async function mountWalkman(state = walkmanState(), onExit = vi.fn()) {
  const view = mountPractice(WalkmanView, { props: { state, onExit }, route: SESSION_ROUTE });
  mounted.push(view);
  await flushPromises();
  return view;
}

const text = (host: HTMLElement, selector: string) =>
  host.querySelector(selector)?.textContent?.trim() ?? '';
const headword = (host: HTMLElement) => text(host, '.walkman-word__headword');
const progressLabel = (host: HTMLElement) => text(host, '.practice-session-shell__progress-label');
const lastPlayedUrl = () => speech.play.mock.calls.at(-1)?.[0] as string | undefined;
const click = (host: HTMLElement, selector: string) =>
  host.querySelector<HTMLButtonElement>(selector)?.click();

async function finishAudio(result: SpeechResult = 'ended'): Promise<void> {
  speech.pending.shift()?.(result);
  await flushPromises();
}

async function pressKey(key: string, init: KeyboardEventInit = {}): Promise<void> {
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true, ...init }),
  );
  document.body.dispatchEvent(
    new KeyboardEvent('keyup', { key, code: key, bubbles: true, cancelable: true }),
  );
  await flushPromises();
}

describe('WalkmanView', () => {
  it('shows the first word with syllables and IPA and plays it with the speed preferences', async () => {
    const store = usePracticePreferencesStore();
    store.update('answer', { playRate: 0.8, playCount: 2 });
    const { host } = await mountWalkman();
    expect(text(host, 'h1')).toBe('IELTS vocabulary · Chapter 1 · Walkman');
    expect(headword(host)).toBe('apple');
    expect(text(host, '.walkman-word__syllables')).toBe('app·le');
    expect(text(host, '.walkman-word__phonetic')).toBe('/ˈapple/');
    expect(progressLabel(host)).toBe('1 / 3');
    expect(host.querySelector('.walkman-word__senses')).toBeNull();
    expect(speech.play).toHaveBeenCalledWith('/speech/en-GB/apple', { rate: 0.8, times: 2 });
    expect(speech.prefetch).toHaveBeenCalledWith(['/speech/en-GB/river', '/speech/en-GB/bright']);
    expect(fetchSpy).toHaveBeenCalledWith('/api/tts/health', expect.anything());
    expect(host.querySelector('.walkman-view__banner')).toBeNull();
  });

  it('waits the gap after the audio, then plays the next word', async () => {
    usePracticePreferencesStore().update('walkman', { gapSeconds: 3 });
    const { host } = await mountWalkman();
    await finishAudio();
    vi.advanceTimersByTime(2_999);
    expect(speech.play).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await flushPromises();
    expect(speech.play).toHaveBeenCalledTimes(2);
    expect(lastPlayedUrl()).toBe('/speech/en-GB/river');
    expect(headword(host)).toBe('river');
    expect(progressLabel(host)).toBe('2 / 3');
  });

  it('shows the meaning behind a toggle that is remembered as a preference', async () => {
    const store = usePracticePreferencesStore();
    const { host } = await mountWalkman();
    const toggle = host.querySelector<HTMLButtonElement>('.walkman-word__toggle');
    expect(toggle?.textContent?.trim()).toBe('Show meaning');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    toggle?.click();
    await nextTick();
    expect(store.preferences.walkman.showMeaning).toBe(true);
    expect(text(host, '.walkman-word__senses')).toContain('苹果');
    expect(toggle?.textContent?.trim()).toBe('Hide meaning');
  });

  it('pauses the loop when the browser blocks the audio and replays on the tap', async () => {
    const { host } = await mountWalkman();
    await finishAudio('blocked');
    const unlock = host.querySelector<HTMLButtonElement>('.walkman-notice__unlock');
    expect(unlock?.textContent?.trim()).toBe('Click or tap to enable sound');
    vi.advanceTimersByTime(30_000);
    await flushPromises();
    expect(speech.play).toHaveBeenCalledTimes(1);
    unlock?.click();
    await flushPromises();
    expect(speech.play).toHaveBeenCalledTimes(2);
    expect(lastPlayedUrl()).toBe('/speech/en-GB/apple');
    expect(host.querySelector('.walkman-notice__unlock')).toBeNull();
  });

  it('pauses on an audio error, says why and retries', async () => {
    const { host } = await mountWalkman();
    speech.errorCode = 'tts_unavailable';
    await finishAudio('error');
    const notice = host.querySelector('.walkman-notice--error');
    expect(notice?.getAttribute('role')).toBe('alert');
    expect(notice?.textContent).toContain('The audio could not be played.');
    expect(text(host, '.walkman-notice__reason')).not.toBe('');
    click(host, '.walkman-notice__retry');
    await flushPromises();
    expect(speech.play).toHaveBeenCalledTimes(2);
  });

  it('answers the walkman shortcuts: Alt pauses, arrows move, left arrow saves', async () => {
    const { host } = await mountWalkman();
    await pressKey('Alt', { altKey: true });
    expect(speech.stop).toHaveBeenCalled();
    expect(text(host, '.walkman-notice__paused')).toBe('Paused');
    await pressKey('ArrowDown');
    expect(headword(host)).toBe('river');
    expect(speech.play).toHaveBeenCalledTimes(1);
    await pressKey('Alt', { altKey: true });
    expect(lastPlayedUrl()).toBe('/speech/en-GB/river');
    await pressKey('ArrowUp');
    expect(headword(host)).toBe('apple');
    expect(lastPlayedUrl()).toBe('/speech/en-GB/apple');
    await pressKey('ArrowLeft');
    expect(PracticeApi.setFavorite).toHaveBeenCalledWith({
      wordKey: 'apple',
      favorite: true,
      addToReview: true,
      localDate: toLocalDate(),
    });
  });

  it('saves and un-saves the word from the button, honouring "add saved words to review"', async () => {
    usePracticePreferencesStore().update('review', { addFavoritesToReview: false });
    const { host } = await mountWalkman();
    const star = () => host.querySelector<HTMLButtonElement>('.walkman-controls__favorite');
    expect(star()?.getAttribute('aria-label')).toBe('Save word');
    star()?.click();
    await flushPromises();
    expect(PracticeApi.setFavorite).toHaveBeenLastCalledWith({ wordKey: 'apple', favorite: true });
    expect(star()?.getAttribute('aria-pressed')).toBe('true');
    expect(star()?.getAttribute('aria-label')).toBe('Saved');
    star()?.click();
    await flushPromises();
    expect(PracticeApi.setFavorite).toHaveBeenLastCalledWith({ wordKey: 'apple', favorite: false });
    expect(star()?.getAttribute('aria-pressed')).toBe('false');
  });

  it('reports a failed save inline and clears it on the next word', async () => {
    vi.mocked(PracticeApi.setFavorite).mockRejectedValue(new ApiError('', 0, 'network'));
    const { host } = await mountWalkman();
    click(host, '.walkman-controls__favorite');
    await flushPromises();
    expect(host.querySelector('.walkman-controls__error')?.getAttribute('role')).toBe('alert');
    click(host, '.walkman-controls__next');
    await flushPromises();
    expect(host.querySelector('.walkman-controls__error')).toBeNull();
  });

  it('finishes after the last word, marks the session completed once and offers to listen again', async () => {
    const { host } = await mountWalkman();
    for (let word = 0; word < 3; word += 1) {
      await finishAudio();
      vi.advanceTimersByTime(2_000);
      await flushPromises();
    }
    expect(text(host, '.walkman-notice')).toContain('You have heard all 3 words.');
    expect(progressLabel(host)).toBe('3 / 3');
    const completions = vi
      .mocked(PracticeApi.patchSession)
      .mock.calls.filter(([, patch]) => patch.isCompleted === true);
    expect(completions).toHaveLength(1);
    expect(completions[0]?.[1]).toMatchObject({ totalItems: 3, completedItems: 3 });
    expect(PracticeApi.postAttempts).not.toHaveBeenCalled();
    click(host, '.walkman-notice__again');
    await flushPromises();
    expect(headword(host)).toBe('apple');
    expect(lastPlayedUrl()).toBe('/speech/en-GB/apple');
  });

  it('starts over after the last word when the list loops', async () => {
    usePracticePreferencesStore().update('walkman', { loop: true });
    const { host } = await mountWalkman();
    await pressKey('ArrowDown');
    await pressKey('ArrowDown');
    await pressKey('ArrowDown');
    expect(headword(host)).toBe('apple');
    expect(lastPlayedUrl()).toBe('/speech/en-GB/apple');
    expect(host.querySelector('.walkman-notice')).toBeNull();
  });

  it('keeps its position and audio when a layout switch re-creates the view', async () => {
    const generation = ref(0);
    const state = walkmanState();
    // MainLayout re-creates the route component across breakpoints: same app, same route.
    const host = defineComponent({
      name: 'LayoutSwitchHost',
      setup: () => () => h(WalkmanView, { key: generation.value, state }),
    });
    const view = mountPractice(host, { route: SESSION_ROUTE });
    mounted.push(view);
    await flushPromises();
    await pressKey('ArrowDown');
    await pressKey('ArrowDown');
    expect(headword(view.host)).toBe('bright');
    generation.value += 1;
    await flushPromises();
    expect(hasRun(RUN_KEY)).toBe(true);
    expect(headword(view.host)).toBe('bright');
    expect(progressLabel(view.host)).toBe('3 / 3');
    expect(speech.play).toHaveBeenCalledTimes(3);
    expect(speech.stop).not.toHaveBeenCalled();
  });

  it('resumes a reopened session after the words it already passed', async () => {
    const { host } = await mountWalkman(walkmanState({ completedItems: 2 }));
    expect(headword(host)).toBe('bright');
    expect(lastPlayedUrl()).toBe('/speech/en-GB/bright');
  });

  it('patches progress and active time periodically', async () => {
    await mountWalkman();
    await pressKey('ArrowDown');
    vi.advanceTimersByTime(30_000);
    await flushPromises();
    const patch = vi.mocked(PracticeApi.patchSession).mock.calls.at(-1)?.[1];
    expect(patch).toMatchObject({ totalItems: 3, completedItems: 1, localDate: toLocalDate() });
    expect(patch?.activeMsDelta).toBeGreaterThan(0);
  });

  it('saves progress, releases its run and emits exit', async () => {
    const onExit = vi.fn();
    const { host } = await mountWalkman(walkmanState(), onExit);
    await pressKey('ArrowDown');
    click(host, '.practice-session-shell__exit');
    await flushPromises();
    expect(onExit).toHaveBeenCalledOnce();
    expect(hasRun(RUN_KEY)).toBe(false);
    expect(PracticeApi.patchSession).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ completedItems: 1, totalItems: 3 }),
    );
  });

  it('releases its run when the route leaves the session', async () => {
    const state = walkmanState();
    // Like a RouterView: the view is unmounted because the route changed.
    const host = defineComponent({
      name: 'RouteHost',
      setup: () => {
        const route = useRoute();
        return () => (route.path === SESSION_ROUTE.path ? h(WalkmanView, { state }) : h('div'));
      },
    });
    const view = mountPractice(host, { route: SESSION_ROUTE });
    mounted.push(view);
    await flushPromises();
    expect(hasRun(RUN_KEY)).toBe(true);
    vi.advanceTimersByTime(5_000);
    await view.router.push('/practice');
    await flushPromises();
    expect(view.host.querySelector('.walkman-view')).toBeNull();
    expect(hasRun(RUN_KEY)).toBe(false);
    expect(PracticeApi.patchSession).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ activeMsDelta: 5_000, completedItems: 0 }),
    );
  });

  it('warns when the speech service reports it is down', async () => {
    fetchSpy.mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ ok: false }))));
    const { host } = await mountWalkman();
    expect(host.querySelector('.walkman-view__banner')?.textContent?.trim()).not.toBe('');
  });

  it('opens the practice settings and ignores walkman keys while they are open', async () => {
    const { host } = await mountWalkman();
    click(host, '.walkman-view__settings');
    await flushPromises();
    expect(document.body.querySelector('.p-dialog')?.textContent).toContain('Practice settings');
    await pressKey('ArrowDown');
    expect(headword(host)).toBe('apple');
  });

  it('switches to another mode like the other word sessions (W3 fix list 15)', async () => {
    vi.mocked(PracticeApi.startSession).mockResolvedValue(
      makeWordSessionState(2, { session: makeSession({ id: 7 }) }),
    );
    const view = await mountWalkman();
    const replace = vi.spyOn(view.router, 'replace');
    view.host.querySelector<HTMLButtonElement>('button[aria-label="Practice mode"]')?.click();
    await flushPromises();
    const item = (label: string) =>
      [...document.body.querySelectorAll<HTMLButtonElement>('.word-picker-list__item')].find(
        (candidate) =>
          candidate.querySelector('.word-picker-list__label')?.textContent?.trim() === label,
      );
    expect(item('Walkman')?.disabled).toBe(true);
    item('Dictation')?.click();
    await flushPromises();
    expect(PracticeApi.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'chapter', mode: 'dictation', chapterId: 101, bookId: 1 }),
    );
    expect(replace).toHaveBeenCalledWith('/practice/session/words?session=7');
    expect(usePracticePreferencesStore().preferences.lastWordMode).toBe('dictation');
  });

  it('explains a failed mode switch inline', async () => {
    vi.mocked(PracticeApi.startSession).mockRejectedValue(new ApiError('', 409, 'all_mastered'));
    const { host } = await mountWalkman();
    host.querySelector<HTMLButtonElement>('button[aria-label="Practice mode"]')?.click();
    await flushPromises();
    [...document.body.querySelectorAll<HTMLButtonElement>('.word-picker-list__item')]
      .find((candidate) => candidate.textContent?.includes('Recall spelling'))
      ?.click();
    await flushPromises();
    expect(text(host, '.walkman-view__error')).toContain('already mastered');
  });

  it('gives the keys back to the walkman after a click on the gap buttons (W-11)', async () => {
    const { host } = await mountWalkman();
    const increase = host.querySelector<HTMLButtonElement>(
      '.walkman-options button[aria-label="Increase"]',
    );
    // Vue drops events stamped no later than its listener (the fake clock has not moved).
    vi.setSystemTime(Date.now() + 1);
    increase?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    increase?.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    await flushPromises();
    expect(usePracticePreferencesStore().preferences.walkman.gapSeconds).toBe(3);
    expect(document.activeElement).toBe(document.body);
    await pressKey('Alt', { altKey: true });
    expect(text(host, '.walkman-notice__paused')).toBe('Paused');
  });

  it('offers only the settings the walkman uses (M-16)', async () => {
    const { host } = await mountWalkman();
    click(host, '.walkman-view__settings');
    await flushPromises();
    const labels = [...document.body.querySelectorAll('.settings-field__label')].map((label) =>
      label.textContent?.trim(),
    );
    expect(labels).toEqual(['Playback speed', 'Plays per word']);
  });

  it('explains an empty session instead of playing', async () => {
    const empty = makeWordSessionState(0, { session: makeSession({ mode: 'walkman' }) });
    const { host } = await mountWalkman(empty);
    expect(text(host, '.practice-async-state')).toBe('This session has no words to play.');
    expect(speech.play).not.toHaveBeenCalled();
  });
});
