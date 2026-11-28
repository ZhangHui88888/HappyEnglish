import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { nextTick } from 'vue';
import { resetOverlayCloseStackForTests } from 'src/composables/useOverlayCloseStack';
import type { AttemptInput, WordSessionState } from 'src/models/practice';
import WordSessionView from 'src/pages/practice-session/words/WordSessionView.vue';
import type * as ApiClientModule from 'src/services/api-client';
import { apiRequest } from 'src/services/api-client';
import { PracticeApi, practiceSpeechUrl } from 'src/services/practice-api';
import { releaseRun } from 'src/services/practice/shared/active-runs';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import {
  makeBookDetail,
  makeLearnerState,
  makeSession,
  makeWordSessionState,
} from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

/**
 * Automatic moves of a word session (W-01, W-15, R-words-4, R-words-5): they wait while an
 * overlay is open or the page is hidden and start their whole wait again afterwards.
 */

const speech = vi.hoisted(() => ({
  plays: [] as string[],
  /** Results of the next plays, in order; resolved plays end at once. */
  results: [] as string[],
  /** A play that only ends when the test says so. */
  hold: null as null | ((result: string) => void),
  holdNext: false,
}));

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
vi.mock('src/services/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClientModule>()),
  apiRequest: vi.fn(),
}));
vi.mock('src/composables/practice/sessions/useSpeechPlayer', async () => {
  const { ref } = await import('vue');
  return {
    useSpeechPlayer: () => ({
      play: (url: string) => {
        speech.plays.push(url);
        if (speech.holdNext) {
          speech.holdNext = false;
          return new Promise((resolve) => {
            speech.hold = resolve;
          });
        }
        return Promise.resolve(speech.results.shift() ?? 'ended');
      },
      stop: () => undefined,
      prefetch: () => undefined,
      isPlaying: ref(false),
      lastErrorCode: ref(''),
    }),
  };
});
// The real dialog holds the session while it is visible (practice-settings-dialog tests).
vi.mock('src/pages/practice-session/shared/settings/PracticeSettingsDialog.vue', async () => {
  const { defineComponent, h, toRef } = await import('vue');
  const { useSessionHold } = await import('src/composables/practice/sessions/useSessionHold');
  return {
    default: defineComponent({
      name: 'SettingsDialogStub',
      props: { visible: Boolean },
      emits: ['update:visible'],
      setup(props, { emit }) {
        useSessionHold(toRef(props, 'visible'));
        return () =>
          props.visible
            ? h('button', { class: 'settings-stub', onClick: () => emit('update:visible', false) })
            : null;
      },
    }),
  };
});

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function mountSession(state: WordSessionState): MountedPractice {
  vi.mocked(PracticeApi.getSession).mockResolvedValue(state);
  const result = mountPractice(WordSessionView, {
    route: { path: '/practice/session/words', query: { session: String(state.session.id) } },
  });
  mounted.push(result);
  return result;
}

const answerInput = (host: HTMLElement): HTMLInputElement | null =>
  host.querySelector<HTMLInputElement>('input.word-answer-input');

function typeInto(host: HTMLElement, value: string): void {
  const input = answerInput(host);
  if (!input) throw new Error('the answer input is not rendered');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

const byLabel = (root: ParentNode, label: string): HTMLButtonElement | null =>
  root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

const progress = (host: HTMLElement): string =>
  host.querySelector('.practice-session-shell__progress-label')?.textContent?.trim() ?? '';

const postedAttempts = (): AttemptInput[] =>
  vi.mocked(PracticeApi.postAttempts).mock.calls.flatMap(([, batch]) => batch.attempts);

async function passTime(ms: number): Promise<void> {
  await flushPromises();
  vi.advanceTimersByTime(ms);
  await flushPromises();
}

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

function continuous(seconds = 3): void {
  usePracticePreferencesStore().update('answer', {
    continuous: true,
    continuousGapSeconds: seconds,
  });
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
  });
  vi.clearAllMocks();
  warn = vi.spyOn(console, 'warn');
  speech.plays.length = 0;
  speech.results.length = 0;
  speech.hold = null;
  speech.holdNext = false;
  vi.mocked(practiceSpeechUrl).mockImplementation((text, accent) => `/speech/${accent}/${text}`);
  vi.mocked(apiRequest).mockResolvedValue({ ok: true });
  vi.mocked(PracticeApi.postAttempts).mockResolvedValue({ states: [] });
  vi.mocked(PracticeApi.patchSession).mockResolvedValue({ session: makeSession() });
  vi.mocked(PracticeApi.harvestExamples).mockResolvedValue({ examples: {} });
  vi.mocked(PracticeApi.setMastery).mockResolvedValue({ state: makeLearnerState() });
  vi.mocked(PracticeApi.getBook).mockResolvedValue({ book: makeBookDetail(3) });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  releaseRun('words:1');
  await flushPromises();
  vi.useRealTimers();
  resetOverlayCloseStackForTests();
  Reflect.deleteProperty(document, 'visibilityState');
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('word session — automatic moves wait behind overlays (W-01)', () => {
  it('continuous dictation waits while the practice settings are open, then waits anew', async () => {
    continuous(3);
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();

    byLabel(host, 'Practice settings')?.click();
    await passTime(10_000);
    expect(progress(host)).toBe('0/3');
    host.querySelector<HTMLButtonElement>('.settings-stub')?.click();
    await passTime(2999);
    expect(progress(host)).toBe('0/3');
    await passTime(1);
    expect(progress(host)).toBe('1/3');
  });

  it('the word list and the toolbar menus hold the session too', async () => {
    continuous(3);
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();

    byLabel(host, 'Word list')?.click();
    await passTime(10_000);
    expect(progress(host)).toBe('0/3');
    byLabel(host, 'Word list')?.click();
    await passTime(3000);
    expect(progress(host)).toBe('1/3');

    byLabel(host, 'Practice mode')?.click();
    await passTime(10_000);
    expect(progress(host)).toBe('1/3');
  });

  it('the 0.8 s reveal of a right answer waits while the word list is open', async () => {
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();

    typeInto(host, 'apple');
    await nextTick();
    byLabel(host, 'Word list')?.click();
    await passTime(5000);
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/apple');
    byLabel(host, 'Word list')?.click();
    await passTime(799);
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/apple');
    await passTime(1);
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/river');
  });

  it('nothing moves on while the page is hidden', async () => {
    continuous(3);
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();

    setVisibility('hidden');
    await passTime(30_000);
    expect(progress(host)).toBe('0/3');
    setVisibility('visible');
    await passTime(3000);
    expect(progress(host)).toBe('1/3');
  });
});

describe('word session — continuous dictation details', () => {
  it('never submits an unfinished input-method composition (R-words-4)', async () => {
    continuous(3);
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();
    const input = answerInput(host);

    input?.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    typeInto(host, "rec'ei");
    await passTime(10_000);
    expect(postedAttempts()).toEqual([]);
    expect(progress(host)).toBe('0/3');

    input?.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    typeInto(host, 'appl');
    await passTime(2999);
    expect(host.querySelector('.word-reveal-panel')).toBeNull();
    await passTime(1);
    expect(host.querySelector('.word-reveal-panel__typed s')?.textContent).toBe('appl');
  });

  it('counts from the end of the example sentence played over the word (R-words-5)', async () => {
    continuous(3);
    speech.holdNext = true;
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();
    expect(speech.plays).toEqual(['/speech/en-GB/apple']);

    // The example replaces the word's own play, whose end is never reported.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', altKey: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt' }));
    await passTime(0);
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/The word apple appears in this sentence.');
    speech.hold?.('cancelled');
    await passTime(3000);
    expect(progress(host)).toBe('1/3');
  });

  it('keeps a skipped word in the session meta right away (W-15)', async () => {
    continuous(3);
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();

    await passTime(3000);
    expect(progress(host)).toBe('1/3');
    expect(PracticeApi.patchSession).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        completedItems: 1,
        meta: { skippedWordKeys: ['apple'] },
      }),
    );
    expect(postedAttempts()).toEqual([]);
  });
});
