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
import { makeSession, makeWordSessionState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

const speech = vi.hoisted(() => ({ plays: [] as string[] }));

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
        return Promise.resolve('ended');
      },
      stop: () => undefined,
      prefetch: () => undefined,
      isPlaying: ref(false),
      lastErrorCode: ref(''),
    }),
  };
});

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function sessionOf(mode: string, wordCount: number): WordSessionState {
  return makeWordSessionState(wordCount, {
    session: makeSession({ mode, totalItems: wordCount }),
  });
}

function mountSession(state: WordSessionState): MountedPractice {
  vi.mocked(PracticeApi.getSession).mockResolvedValue(state);
  const result = mountPractice(WordSessionView, {
    route: { path: '/practice/session/words', query: { session: String(state.session.id) } },
  });
  mounted.push(result);
  return result;
}

/** A key press with the focus on the page (choice steps have no input). */
function pressKey(key: string, code = key): void {
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }),
  );
}

const pressDigit = (digit: number): void => pressKey(String(digit), `Digit${digit}`);

const text = (host: HTMLElement, selector: string): string =>
  host.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const optionTones = (host: HTMLElement): string[] =>
  [...host.querySelectorAll('.word-choice-option')].map(
    (option) =>
      [...option.classList].find((name) => name.startsWith('word-choice-option--'))?.slice(20) ??
      '',
  );

const buttonWithText = (host: HTMLElement, label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent?.trim() === label,
  );

const postedAttempts = (): AttemptInput[] =>
  vi.mocked(PracticeApi.postAttempts).mock.calls.flatMap(([, batch]) => batch.attempts);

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
  vi.mocked(practiceSpeechUrl).mockImplementation((text, accent) => `/speech/${accent}/${text}`);
  vi.mocked(apiRequest).mockResolvedValue({ ok: true });
  vi.mocked(PracticeApi.postAttempts).mockResolvedValue({ states: [] });
  vi.mocked(PracticeApi.patchSession).mockResolvedValue({ session: makeSession() });
  vi.mocked(PracticeApi.harvestExamples).mockResolvedValue({ examples: {} });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  releaseRun('words:1');
  await flushPromises();
  vi.useRealTimers();
  resetOverlayCloseStackForTests();
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('word session — choice steps', () => {
  it('listen-choice: picks with keys 1–4, reveals the word and moves on after 0.8 s', async () => {
    usePracticePreferencesStore().update('answer', { wrongLoop: false });
    const { host } = mountSession(sessionOf('listen_choice', 3));
    await flushPromises();

    expect(speech.plays).toEqual(['/speech/en-GB/apple']);
    expect(text(host, '.word-choice-step__prompt')).toBe('Choose the meaning of the word you hear');
    expect(host.querySelector('.word-choice-step__word')).toBeNull();
    expect(text(host, '.word-example-line__sentence')).toBe(
      'The word ___ appears in this sentence.',
    );
    const cards = [...host.querySelectorAll('.word-choice-option')];
    expect(cards.map((card) => card.querySelector('kbd')?.textContent)).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
    expect(text(host, '.word-choice-option__pos')).toBe('n.');
    expect(text(host, '.word-choice-option__text')).toBe('苹果');
    expect(text(host, '.word-choice-step__unknown')).toBe('5 I don’t know');

    pressDigit(1);
    await nextTick();
    expect(optionTones(host)).toEqual(['correct', 'muted', 'muted', 'muted']);
    expect(text(host, '.word-reveal-panel__word')).toBe('app·le');
    await passTime(800);
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/river');

    pressDigit(3);
    await nextTick();
    expect(optionTones(host)).toEqual(['muted', 'correct', 'wrong', 'muted']);
    await passTime(5000);
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/river');
    pressKey('Enter');
    await flushPromises();
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/bright');

    pressDigit(5);
    await nextTick();
    expect(optionTones(host)).toEqual(['muted', 'muted', 'correct', 'muted']);
    buttonWithText(host, 'Next')?.click();
    await flushPromises();
    expect(text(host, '.word-session-summary__title')).toBe('Session complete');

    expect(postedAttempts()).toEqual([
      expect.objectContaining({
        wordKey: 'apple',
        mode: 'listen_choice',
        isCorrect: true,
        wordOutcome: 'correct',
      }),
      expect.objectContaining({
        wordKey: 'river',
        mode: 'listen_choice',
        isCorrect: false,
        wordOutcome: 'wrong',
      }),
      expect.objectContaining({
        wordKey: 'bright',
        mode: 'listen_choice',
        isCorrect: false,
        wordOutcome: 'wrong',
      }),
    ]);
    expect(postedAttempts().some((attempt) => 'answer' in attempt)).toBe(false);
  });

  it('the eye button shows the word without answering, which counts as “don’t know”', async () => {
    const { host } = mountSession(sessionOf('listen_choice', 2));
    await flushPromises();

    const eye = host.querySelector<HTMLButtonElement>('button[aria-label="Show the answer"]');
    eye?.click();
    await nextTick();
    expect(optionTones(host)).toEqual(['correct', 'muted', 'muted', 'muted']);
    expect(text(host, '.word-reveal-panel__word')).toBe('app·le');
    await passTime(3000);
    expect(postedAttempts()).toEqual([
      expect.objectContaining({ wordKey: 'apple', isCorrect: false, wordOutcome: 'wrong' }),
    ]);
  });

  it('read-choice shows the word and the complete example, and plays after the answer', async () => {
    const { host } = mountSession(sessionOf('read_choice', 2));
    await flushPromises();

    expect(speech.plays).toEqual([]);
    expect(text(host, '.word-choice-step__word')).toBe('apple');
    expect(text(host, '.word-choice-step__prompt')).toBe('Choose the meaning of this word');
    expect(text(host, '.word-example-line__sentence')).toBe(
      'The word apple appears in this sentence.',
    );
    expect(host.querySelector('button[aria-label="Show the answer"]')).toBeNull();

    host.querySelectorAll<HTMLButtonElement>('.word-choice-option')[0]?.click();
    await flushPromises();
    expect(speech.plays).toEqual(['/speech/en-GB/apple']);
  });

  it('digits typed in the answer input never pick an option', async () => {
    const { host } = mountSession(sessionOf('dictation', 2));
    await flushPromises();
    const input = host.querySelector<HTMLInputElement>('input.word-answer-input');
    input?.dispatchEvent(
      new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true, cancelable: true }),
    );
    await nextTick();
    expect(host.querySelector('.word-reveal-panel')).toBeNull();
  });
});

describe('word session — smart mode', () => {
  it('runs rounds of ten: listen-choice for the round, then dictation for the same words', async () => {
    const state = sessionOf('smart', 12);
    const { host } = mountSession(state);
    await flushPromises();
    const keys = state.words.map((word) => word.wordKey);

    expect(text(host, '.word-step-area__round')).toBe('Round 1 of 2');
    for (let index = 0; index < 10; index += 1) {
      expect(host.querySelector('.word-choice-step')).not.toBeNull();
      expect(speech.plays.at(-1)).toBe(`/speech/en-GB/${keys[index] ?? ''}`);
      pressDigit((index % 4) + 1);
      await passTime(800);
    }

    expect(host.querySelector('.word-choice-step')).toBeNull();
    expect(host.querySelector('input.word-answer-input')).not.toBeNull();
    expect(text(host, '.word-step-area__round')).toBe('Round 1 of 2');
    for (let index = 0; index < 10; index += 1) {
      expect(speech.plays.at(-1)).toBe(`/speech/en-GB/${keys[index] ?? ''}`);
      const input = host.querySelector<HTMLInputElement>('input.word-answer-input');
      if (input) {
        input.value = keys[index] ?? '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await passTime(800);
    }

    expect(text(host, '.word-step-area__round')).toBe('Round 2 of 2');
    expect(host.querySelector('.word-choice-step')).not.toBeNull();
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/forest');

    const appleAttempts = postedAttempts().filter((attempt) => attempt.wordKey === 'apple');
    expect(appleAttempts).toEqual([
      expect.objectContaining({ mode: 'listen_choice', isCorrect: true }),
      expect.objectContaining({ mode: 'dictation', isCorrect: true, wordOutcome: 'correct' }),
    ]);
    expect(appleAttempts[0]).not.toHaveProperty('wordOutcome');
  });
});
