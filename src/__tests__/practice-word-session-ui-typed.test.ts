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
import { toLocalDate } from 'src/utils/practice-dates';
import { makeLearnerState, makeSession, makeWordSessionState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

const speech = vi.hoisted(() => ({
  plays: [] as Array<{ url: string; rate: number | undefined; times: number | undefined }>,
  results: [] as string[],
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
      play: (url: string, options: { rate?: number; times?: number } = {}) => {
        speech.plays.push({ url, rate: options.rate, times: options.times });
        return Promise.resolve(speech.results.shift() ?? 'ended');
      },
      stop: () => undefined,
      prefetch: () => undefined,
      isPlaying: ref(false),
      lastErrorCode: ref('tts_unavailable'),
    }),
  };
});
vi.mock('src/pages/practice-session/shared/settings/PracticeSettingsDialog.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'SettingsDialogStub',
      props: { visible: Boolean },
      emits: ['update:visible'],
      setup: (props) => () => (props.visible ? h('div', { class: 'settings-stub' }) : null),
    }),
  };
});

const mounted: MountedPractice[] = [];
const sessionIds = new Set<number>();
let warn: MockInstance<typeof console.warn>;

function mountSession(state: WordSessionState): MountedPractice {
  vi.mocked(PracticeApi.getSession).mockResolvedValue(state);
  sessionIds.add(state.session.id);
  const result = mountPractice(WordSessionView, {
    route: { path: '/practice/session/words', query: { session: String(state.session.id) } },
  });
  mounted.push(result);
  return result;
}

function answerInput(host: HTMLElement): HTMLInputElement {
  const input = host.querySelector<HTMLInputElement>('input.word-answer-input');
  if (!input) throw new Error('the answer input is not rendered');
  return input;
}

function typeInto(host: HTMLElement, value: string): void {
  const input = answerInput(host);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function press(target: EventTarget, key: string, init: KeyboardEventInit = {}): void {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
  );
}

const text = (host: HTMLElement, selector: string): string =>
  host.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const postedAttempts = (): AttemptInput[] =>
  vi.mocked(PracticeApi.postAttempts).mock.calls.flatMap(([, batch]) => batch.attempts);

const lastPlayed = (): string => speech.plays.at(-1)?.url ?? '';

/** Lets pending watchers schedule their timers, then moves the fake clock on. */
async function passTime(ms: number): Promise<void> {
  await flushPromises();
  vi.advanceTimersByTime(ms);
  await flushPromises();
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
  });
  vi.clearAllMocks();
  warn = vi.spyOn(console, 'warn');
  speech.plays.length = 0;
  speech.results.length = 0;
  vi.mocked(practiceSpeechUrl).mockImplementation((text, accent) => `/speech/${accent}/${text}`);
  vi.mocked(apiRequest).mockResolvedValue({ ok: true });
  vi.mocked(PracticeApi.postAttempts).mockResolvedValue({ states: [] });
  vi.mocked(PracticeApi.patchSession).mockResolvedValue({ session: makeSession() });
  vi.mocked(PracticeApi.harvestExamples).mockResolvedValue({ examples: {} });
  vi.mocked(PracticeApi.setMastery).mockResolvedValue({ state: makeLearnerState() });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  sessionIds.forEach((id) => releaseRun(`words:${id}`));
  sessionIds.clear();
  await flushPromises();
  vi.useRealTimers();
  resetOverlayCloseStackForTests();
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('word session — typed steps', () => {
  it('renders the answer input of the input contract and plays the word', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    expect(host.querySelector('.practice-async-state--loading')).not.toBeNull();
    await flushPromises();

    expect(PracticeApi.getSession).toHaveBeenCalledWith(1);
    expect(apiRequest).toHaveBeenCalledWith('/tts/health');
    const input = answerInput(host);
    expect(input.getAttribute('type')).toBe('text');
    expect(input.getAttribute('lang')).toBe('en');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('autocapitalize')).toBe('off');
    expect(input.getAttribute('autocorrect')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(input.hasAttribute('name')).toBe(false);
    expect(input.closest('form')).toBeNull();
    expect(input.placeholder).toBe('Write the word you hear');
    expect(document.activeElement).toBe(input);
    expect(text(host, '.practice-session-shell__title')).toBe('IELTS vocabulary · Chapter 1');
    expect(text(host, '.practice-session-shell__progress-label')).toBe('0/2');
    expect(speech.plays).toEqual([{ url: '/speech/en-GB/apple', rate: 1, times: 1 }]);
    expect(text(host, '.word-example-line__sentence')).toBe(
      'The word ___ appears in this sentence.',
    );
  });

  it('auto-submits the right spelling, reveals it for 0.8 s and posts one correct outcome', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    typeInto(host, ' Apple ');
    await nextTick();
    expect(text(host, '.word-reveal-panel__word')).toBe('app·le');
    expect(answerInput(host).readOnly).toBe(true);
    expect(host.querySelector('.word-reveal-panel__typed')).toBeNull();

    await passTime(799);
    expect(lastPlayed()).toBe('/speech/en-GB/apple');
    await passTime(1);
    expect(lastPlayed()).toBe('/speech/en-GB/river');
    expect(host.querySelector('.word-reveal-panel')).toBeNull();
    expect(answerInput(host).value).toBe('');

    await passTime(3000);
    expect(PracticeApi.postAttempts).toHaveBeenCalledTimes(1);
    expect(vi.mocked(PracticeApi.postAttempts).mock.calls[0]?.[1].localDate).toBe(toLocalDate());
    expect(postedAttempts()).toEqual([
      expect.objectContaining({
        wordKey: 'apple',
        mode: 'dictation',
        isCorrect: true,
        isFirstTry: true,
        wordOutcome: 'correct',
        answer: 'Apple',
      }),
    ]);
  });

  it('Enter submits and also skips the reveal wait', async () => {
    usePracticePreferencesStore().update('answer', { autoSubmit: false });
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    typeInto(host, 'apple');
    await nextTick();
    expect(host.querySelector('.word-reveal-panel')).toBeNull();
    press(answerInput(host), 'Enter');
    await nextTick();
    expect(text(host, '.word-reveal-panel__word')).toBe('app·le');
    press(answerInput(host), 'Enter');
    await flushPromises();
    expect(lastPlayed()).toBe('/speech/en-GB/river');
  });

  it('forces the correction after a wrong answer; correction typing posts nothing', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    typeInto(host, 'aple');
    press(answerInput(host), 'Enter');
    await nextTick();
    expect(text(host, '.word-reveal-panel__typed s')).toBe('aple');
    expect(text(host, '.word-reveal-panel__word')).toBe('app·le');
    expect(text(host, '.word-typed-step__guidance')).toBe('Type the correct word to go on.');
    expect(answerInput(host).value).toBe('');
    expect(answerInput(host).readOnly).toBe(false);

    typeInto(host, 'appel');
    press(answerInput(host), 'Enter');
    await nextTick();
    expect(text(host, '.word-typed-step__guidance')).toBe('Not quite. Try again.');
    expect(answerInput(host).value).toBe('');

    // The right spelling stays on the word: the answer is still shown and the word is heard
    // once more; nothing moves on by itself.
    const playsBefore = speech.plays.length;
    typeInto(host, 'apple');
    await flushPromises();
    expect(speech.plays.slice(playsBefore)).toEqual([
      { url: '/speech/en-GB/apple', rate: 1, times: 1 },
    ]);
    expect(text(host, '.word-reveal-panel__word')).toBe('app·le');
    expect(text(host, '.word-reveal-panel__typed s')).toBe('aple');
    expect(text(host, '.word-typed-step__guidance')).toBe('');
    expect(answerInput(host).value).toBe('apple');
    expect(answerInput(host).readOnly).toBe(true);
    expect(answerInput(host).classList.contains('word-answer-input--correct')).toBe(true);
    await passTime(5000);
    expect(text(host, '.word-reveal-panel__word')).toBe('app·le');

    // Enter moves on to the next word, which plays by itself.
    press(answerInput(host), 'Enter');
    await flushPromises();
    expect(lastPlayed()).toBe('/speech/en-GB/river');
    expect(host.querySelector('.word-reveal-panel')).toBeNull();
    expect(answerInput(host).value).toBe('');

    await passTime(3000);
    expect(postedAttempts()).toEqual([
      expect.objectContaining({
        wordKey: 'apple',
        isCorrect: false,
        isFirstTry: true,
        wordOutcome: 'wrong',
        answer: 'aple',
      }),
    ]);
  });

  it('hides the answer after 2 s when it should not stay visible', async () => {
    usePracticePreferencesStore().update('answer', { keepAnswerVisible: false });
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    typeInto(host, 'aple');
    press(answerInput(host), 'Enter');
    await flushPromises();
    expect(host.querySelector('.word-reveal-panel')).not.toBeNull();
    await passTime(2000);
    expect(host.querySelector('.word-reveal-panel')).toBeNull();
    expect(text(host, '.word-typed-step__guidance')).toBe('Now type it from memory.');
  });

  it('ArrowDown leaves the correction without posting anything more', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    typeInto(host, 'aple');
    press(answerInput(host), 'Enter');
    await nextTick();
    press(answerInput(host), 'ArrowDown');
    await flushPromises();
    expect(lastPlayed()).toBe('/speech/en-GB/river');
    expect(text(host, '.practice-session-shell__progress-label')).toBe('1/2');
  });

  it('blocks auto-submit and Enter while an input method is composing', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();
    const input = answerInput(host);

    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    await nextTick();
    expect(text(host, '.word-typed-step__ime')).toBe(
      'Your input method is still composing text. Finish it or switch to English input to answer.',
    );
    typeInto(host, 'apple');
    press(input, 'Enter', { isComposing: true });
    press(input, 'Enter');
    await nextTick();
    expect(host.querySelector('.word-reveal-panel')).toBeNull();

    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    await nextTick();
    expect(host.querySelector('.word-typed-step__ime')).toBeNull();
    expect(text(host, '.word-reveal-panel__word')).toBe('app·le');
  });

  it('recall shows the meaning as the prompt and plays the word after the answer', async () => {
    const state = makeWordSessionState(2, { session: makeSession({ mode: 'recall' }) });
    const { host } = mountSession(state);
    await flushPromises();

    expect(answerInput(host).placeholder).toBe('Write the word for this meaning');
    expect(text(host, '.word-sense-list')).toBe('n. 苹果');
    expect(speech.plays).toEqual([]);
    typeInto(host, 'apple');
    await flushPromises();
    expect(speech.plays).toEqual([{ url: '/speech/en-GB/apple', rate: 1, times: 1 }]);
  });

  it('continuous dictation submits what was typed after the gap and skips an empty answer', async () => {
    usePracticePreferencesStore().update('answer', { continuous: true, continuousGapSeconds: 3 });
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();
    expect(text(host, '.word-typed-step__guidance')).toBe(
      'Continuous dictation: your answer is submitted 3 s after the audio ends.',
    );

    typeInto(host, 'appl');
    await passTime(3000);
    expect(text(host, '.word-reveal-panel__typed s')).toBe('appl');
    expect(host.querySelector('.word-typed-step__guidance')).toBeNull();
    await passTime(2000);
    expect(lastPlayed()).toBe('/speech/en-GB/river');

    await passTime(3000);
    expect(text(host, '.word-session-summary__title')).toBe('Session complete');
    expect(postedAttempts()).toEqual([
      expect.objectContaining({ wordKey: 'apple', wordOutcome: 'wrong', answer: 'appl' }),
    ]);
    const lists = [...host.querySelectorAll('.word-summary-list')].map((list) => ({
      title: list.querySelector('h3')?.textContent?.trim(),
      words: [...list.querySelectorAll('.practice-word-row__headword')].map((node) =>
        node.textContent?.trim(),
      ),
    }));
    expect(lists).toEqual([
      { title: 'Words to review', words: ['apple'] },
      { title: 'Skipped words', words: ['river'] },
    ]);
    expect(text(host, '.word-summary-list__detail')).toBe('You typed: appl');
    // The skipped word is kept with the session, so a reopened session agrees (W-15).
    expect(PracticeApi.patchSession).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ isCompleted: true, meta: { skippedWordKeys: ['river'] } }),
    );
  });

  it('study mode shows the word, posts no attempt and marks the session', async () => {
    usePracticePreferencesStore().update('display', { studyMode: true });
    const { host } = mountSession(makeWordSessionState(1));
    await flushPromises();

    expect(text(host, '.word-typed-step__target')).toBe('apple');
    expect(text(host, '.word-session-notices')).toContain('Study mode is on');
    typeInto(host, 'apple');
    await passTime(800);
    expect(text(host, '.word-session-summary__title')).toBe('Session complete');
    expect(PracticeApi.postAttempts).not.toHaveBeenCalled();
    const patches = vi.mocked(PracticeApi.patchSession).mock.calls.map(([, patch]) => patch);
    expect(patches).toContainEqual(expect.objectContaining({ meta: { studyMode: true } }));
    expect(patches).toContainEqual(expect.objectContaining({ isCompleted: true, totalItems: 1 }));
  });

  it('asks for a tap when autoplay is blocked and replays on the tap', async () => {
    speech.results.push('blocked');
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    const overlay = host.querySelector<HTMLButtonElement>('.word-audio-notice--blocked');
    expect(overlay?.textContent?.trim()).toBe('Click or tap to enable sound');
    overlay?.click();
    await flushPromises();
    expect(speech.plays.map((play) => play.url)).toEqual([
      '/speech/en-GB/apple',
      '/speech/en-GB/apple',
    ]);
    expect(host.querySelector('.word-audio-notice--blocked')).toBeNull();
  });

  it('a failed load offers retry and a skip that records nothing', async () => {
    speech.results.push('error', 'error');
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    expect(text(host, '.word-audio-notice--error')).toContain('The audio could not be played.');
    expect(text(host, '.word-audio-notice--error')).toContain('speech service');
    const [retry, skip] = host.querySelectorAll<HTMLButtonElement>('.word-audio-notice button');
    retry?.click();
    await flushPromises();
    expect(speech.plays).toHaveLength(2);
    skip?.click();
    await flushPromises();
    expect(lastPlayed()).toBe('/speech/en-GB/river');
    expect(host.querySelector('.word-audio-notice--error')).toBeNull();
    expect(text(host, '.practice-session-shell__progress-label')).toBe('1/2');
    expect(document.activeElement).toBe(answerInput(host));
    expect(PracticeApi.patchSession).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ completedItems: 1, meta: { skippedWordKeys: ['apple'] } }),
    );
    await passTime(3000);
    expect(PracticeApi.postAttempts).not.toHaveBeenCalled();
  });

  it('the tap that enables the sound gives the focus back to the answer input (W-12)', async () => {
    speech.results.push('blocked');
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    const overlay = host.querySelector<HTMLButtonElement>('.word-audio-notice--blocked');
    overlay?.focus();
    overlay?.click();
    await flushPromises();
    expect(document.activeElement).toBe(answerInput(host));
  });
});
