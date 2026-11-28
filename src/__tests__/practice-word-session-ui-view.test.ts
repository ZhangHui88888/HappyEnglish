import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { resetOverlayCloseStackForTests } from 'src/composables/useOverlayCloseStack';
import type { WordSessionState } from 'src/models/practice';
import WordSessionView from 'src/pages/practice-session/words/WordSessionView.vue';
import type * as ApiClientModule from 'src/services/api-client';
import { ApiError, apiRequest } from 'src/services/api-client';
import { PracticeApi, practiceSpeechUrl } from 'src/services/practice-api';
import { hasRun, releaseRun } from 'src/services/practice/shared/active-runs';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { toLocalDate } from 'src/utils/practice-dates';
import { makeBookDetail, makeSession, makeWordSessionState } from './practice-fixtures';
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
vi.mock('src/pages/practice-session/words/walkman/WalkmanView.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'WalkmanStub',
      props: { state: { type: Object, required: true } },
      emits: ['exit'],
      setup:
        (props, { emit }) =>
        () =>
          h(
            'button',
            { class: 'walkman-stub', onClick: () => emit('exit') },
            String((props.state as WordSessionState).words.length),
          ),
    }),
  };
});

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function mountView(session?: string): MountedPractice {
  const result = mountPractice(WordSessionView, {
    route: { path: '/practice/session/words', query: session === undefined ? {} : { session } },
  });
  mounted.push(result);
  return result;
}

function mountSession(state: WordSessionState): MountedPractice {
  vi.mocked(PracticeApi.getSession).mockResolvedValue(state);
  return mountView(String(state.session.id));
}

const text = (root: ParentNode, selector: string): string =>
  root.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const byText = (root: ParentNode, label: string): HTMLButtonElement | undefined =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent?.replace(/\s+/g, ' ').trim() === label,
  );

function typeInto(host: HTMLElement, value: string): void {
  const input = host.querySelector<HTMLInputElement>('input.word-answer-input');
  if (!input) throw new Error('the answer input is not rendered');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function pressEnter(host: HTMLElement): void {
  const target = host.querySelector('input.word-answer-input') ?? document.body;
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
  );
}

async function passTime(ms: number): Promise<void> {
  await flushPromises();
  vi.advanceTimersByTime(ms);
  await flushPromises();
}

/** Two words without the loop and the forced correction: apple answered wrong, river right. */
async function finishWithOneMistake(host: HTMLElement): Promise<void> {
  typeInto(host, 'aple');
  pressEnter(host);
  await flushPromises();
  pressEnter(host);
  await flushPromises();
  typeInto(host, 'river');
  await passTime(800);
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
  vi.mocked(PracticeApi.startSession).mockResolvedValue(
    makeWordSessionState(2, { session: makeSession({ id: 7 }) }),
  );
  vi.mocked(PracticeApi.getBook).mockResolvedValue({ book: makeBookDetail(3) });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  ['words:1', 'words:7'].forEach(releaseRun);
  await flushPromises();
  vi.useRealTimers();
  resetOverlayCloseStackForTests();
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('word session view — loading', () => {
  it('shows a failed load with retry and a way back', async () => {
    vi.mocked(PracticeApi.getSession).mockRejectedValueOnce(new ApiError('', 0, 'network'));
    const { host, router } = mountView('1');
    const replace = vi.spyOn(router, 'replace');
    await flushPromises();

    expect(text(host, '.practice-async-state__text')).toBe(
      'Cannot reach the server. Make sure the HappyEnglish API is running, then try again.',
    );
    vi.mocked(PracticeApi.getSession).mockResolvedValueOnce(makeWordSessionState(2));
    byText(host, 'Retry')?.click();
    await flushPromises();
    expect(PracticeApi.getSession).toHaveBeenCalledTimes(2);
    expect(host.querySelector('input.word-answer-input')).not.toBeNull();
    expect(byText(host, 'Back')).toBeUndefined();
    expect(replace).not.toHaveBeenCalled();
  });

  it('an unknown session offers a way back to the list it came from', async () => {
    vi.mocked(PracticeApi.getSession).mockRejectedValue(new ApiError('', 404, 'session_not_found'));
    const { host, router } = mountView('1');
    const replace = vi.spyOn(router, 'replace');
    await flushPromises();

    expect(text(host, '.practice-async-state__text')).toBe(
      'This practice session could not be found. Start a new one.',
    );
    byText(host, 'Back')?.click();
    await flushPromises();
    expect(replace).toHaveBeenCalledWith('/practice');
    expect(hasRun('words:1')).toBe(false);
  });

  it('a missing or malformed id is an unknown session, without a request', async () => {
    const { host } = mountView('abc');
    await flushPromises();
    expect(PracticeApi.getSession).not.toHaveBeenCalled();
    expect(text(host, '.practice-async-state__text')).toContain('could not be found');
    expect(byText(host, 'Back')).toBeDefined();
  });

  it('hands walkman sessions to the walkman view', async () => {
    const state = makeWordSessionState(4, { session: makeSession({ mode: 'walkman' }) });
    const { host, router } = mountSession(state);
    const replace = vi.spyOn(router, 'replace');
    await flushPromises();

    expect(text(host, '.walkman-stub')).toBe('4');
    expect(apiRequest).not.toHaveBeenCalled();
    expect(speech.plays).toEqual([]);
    host.querySelector<HTMLButtonElement>('.walkman-stub')?.click();
    await flushPromises();
    expect(replace).toHaveBeenCalledWith('/practice/books');
  });
});

describe('word session view — run', () => {
  it('keeps the progress when the view is re-created by a layout switch', async () => {
    // MainLayout re-creates the route component when the window crosses a breakpoint.
    const generation = ref(0);
    const Layout = defineComponent({
      name: 'LayoutSwitchHost',
      setup: () => () => h(WordSessionView, { key: generation.value }),
    });
    vi.mocked(PracticeApi.getSession).mockResolvedValue(makeWordSessionState(3));
    const layout = mountPractice(Layout, {
      route: { path: '/practice/session/words', query: { session: '1' } },
    });
    mounted.push(layout);
    const { host } = layout;
    await flushPromises();
    typeInto(host, 'apple');
    await passTime(800);
    expect(speech.plays).toEqual(['/speech/en-GB/apple', '/speech/en-GB/river']);

    generation.value += 1;
    await flushPromises();

    expect(hasRun('words:1')).toBe(true);
    expect(PracticeApi.getSession).toHaveBeenCalledTimes(1);
    expect(text(host, '.practice-session-shell__progress-label')).toBe('1/3');
    expect(speech.plays).toEqual(['/speech/en-GB/apple', '/speech/en-GB/river']);
    expect(PracticeApi.patchSession).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ completedItems: 1, correctItems: 1, totalItems: 3 }),
    );
    typeInto(host, 'river');
    await passTime(800);
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/bright');
  });

  it('leaving the route releases the run', async () => {
    const { router } = mountSession(makeWordSessionState(2));
    await flushPromises();
    await router.push('/practice');
    mounted.splice(0).forEach((entry) => entry.unmount());
    await flushPromises();
    expect(hasRun('words:1')).toBe(false);
  });

  it('resumes after the words skipped before, which count as done (W-15)', async () => {
    const state = makeWordSessionState(3, {
      session: makeSession({ meta: { skippedWordKeys: ['apple', 'river'] } }),
    });
    const { host } = mountSession(state);
    await flushPromises();
    expect(speech.plays).toEqual(['/speech/en-GB/bright']);
    expect(text(host, '.practice-session-shell__progress-label')).toBe('2/3');
    typeInto(host, 'bright');
    await passTime(800);
    const lists = [...host.querySelectorAll('.word-summary-list')].map((list) =>
      list.querySelector('h3')?.textContent?.trim(),
    );
    expect(lists).toEqual(['Skipped words']);
    expect(text(host, '.word-summary-list')).toContain('apple');
  });

  it('a session completed earlier with unanswered words opens on its summary (R-words-3)', async () => {
    const state = makeWordSessionState(3, {
      session: makeSession({ isCompleted: true, meta: { studyMode: true } }),
      answered: [{ wordKey: 'apple', mode: 'dictation', isCorrect: true, wordOutcome: 'correct' }],
    });
    const { host } = mountSession(state);
    await flushPromises();

    expect(text(host, '.word-session-summary__title')).toBe('Session complete');
    expect(host.querySelector('input.word-answer-input')).toBeNull();
    await passTime(60_000);
    expect(PracticeApi.patchSession).not.toHaveBeenCalled();
    expect(PracticeApi.postAttempts).not.toHaveBeenCalled();
    expect(speech.plays).toEqual([]);
  });

  it('resumes after the answered words and leaves out the words marked known before', async () => {
    const state = makeWordSessionState(3, {
      session: makeSession({ meta: { knownWordKeys: ['river'] } }),
      answered: [{ wordKey: 'apple', mode: 'dictation', isCorrect: true, wordOutcome: 'correct' }],
    });
    const { host } = mountSession(state);
    await flushPromises();
    expect(speech.plays).toEqual(['/speech/en-GB/bright']);
    expect(text(host, '.practice-session-shell__progress-label')).toBe('2/3');
  });

  it('suggests the modes without audio when the speech service is down', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ ok: false });
    const { host, router } = mountSession(makeWordSessionState(2));
    const replace = vi.spyOn(router, 'replace');
    await flushPromises();

    expect(text(host, '.word-session-notices')).toContain('The speech service (Kokoro TTS)');
    byText(host, 'Read and choose')?.click();
    await flushPromises();
    expect(PracticeApi.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'chapter', mode: 'read_choice', chapterId: 101 }),
    );
    expect(replace).toHaveBeenCalledWith('/practice/session/words?session=7');
  });

  it('harvests examples for words without one and shows them', async () => {
    const state = makeWordSessionState(2);
    state.words.forEach((word) => delete word.example);
    vi.mocked(PracticeApi.harvestExamples).mockResolvedValue({
      examples: {
        apple: { en: 'An apple fell.', zh: '', match: 'apple', source: 'novel' },
      },
    });
    const { host } = mountSession(state);
    await flushPromises();

    expect(PracticeApi.harvestExamples).toHaveBeenCalledWith(['apple', 'river']);
    expect(text(host, '.word-example-line__sentence')).toBe('An ___ fell.');
  });

  it('patches the progress and the active time every 30 s while answers come in', async () => {
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();
    typeInto(host, 'apple');
    await passTime(800);
    expect(PracticeApi.patchSession).not.toHaveBeenCalled();

    await passTime(30_000);
    expect(PracticeApi.patchSession).toHaveBeenCalledWith(1, {
      localDate: toLocalDate(),
      totalItems: 3,
      completedItems: 1,
      correctItems: 1,
      wrongItems: 0,
      activeMsDelta: 30_000,
    });
    await passTime(30_000);
    expect(PracticeApi.patchSession).toHaveBeenCalledTimes(2);
    expect(vi.mocked(PracticeApi.patchSession).mock.calls[1]?.[1]).toEqual({
      localDate: toLocalDate(),
      activeMsDelta: 30_000,
      totalItems: 3,
      completedItems: 1,
      correctItems: 1,
      wrongItems: 0,
    });
  });

  it('warns inline when the server refused answers', async () => {
    vi.mocked(PracticeApi.postAttempts).mockRejectedValue(
      new ApiError('', 400, 'validation_failed'),
    );
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();
    typeInto(host, 'apple');
    await passTime(800);
    await passTime(3000);
    expect(text(host, '.word-session-notices')).toBe('Some answers could not be saved.');
  });
});

describe('word session view — summary', () => {
  beforeEach(() => {
    usePracticePreferencesStore().update('answer', { wrongLoop: false, requireCorrection: false });
  });

  it('shows the totals after the final flush and completion patch', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();
    await finishWithOneMistake(host);

    expect(text(host, '.word-session-summary__title')).toBe('Session complete');
    const stats = [...host.querySelectorAll('.word-session-summary__stat')].map((stat) =>
      [stat.querySelector('dt')?.textContent, stat.querySelector('dd')?.textContent].join('='),
    );
    expect(stats).toEqual(['Words=2', 'Correct=1', 'Wrong=1', 'Accuracy=50%', 'Time=1 s']);
    expect(text(host, '.word-summary-list__detail')).toBe('You typed: aple');
    expect(PracticeApi.postAttempts).toHaveBeenCalledTimes(1);
    const completion = vi.mocked(PracticeApi.patchSession).mock.calls.at(-1)?.[1];
    expect(completion).toEqual(
      expect.objectContaining({
        localDate: toLocalDate(),
        totalItems: 2,
        completedItems: 2,
        correctItems: 1,
        wrongItems: 1,
        isCompleted: true,
      }),
    );
    expect(vi.mocked(PracticeApi.postAttempts).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(PracticeApi.patchSession).mock.invocationCallOrder.at(-1) ?? 0,
    );
    expect(host.querySelector('.word-action-bar')).toBeNull();
  });

  it('“practise again” starts the same chapter with the wrong words', async () => {
    const { host, push, router } = mountSession(makeWordSessionState(2));
    const replace = vi.spyOn(router, 'replace');
    await flushPromises();
    await finishWithOneMistake(host);

    byText(host, 'Practice the wrong words again (1)')?.click();
    await flushPromises();
    expect(PracticeApi.startSession).toHaveBeenCalledWith({
      kind: 'chapter',
      mode: 'dictation',
      chapterId: 101,
      bookId: 1,
      wordKeys: ['apple'],
      localDate: toLocalDate(),
      shuffle: false,
      dailyLimit: 100,
    });
    expect(replace).toHaveBeenCalledWith('/practice/session/words?session=7');
    expect(push).not.toHaveBeenCalled();
  });

  it('a review practises its wrong words as a mistake practice; the next chapter is offered for chapters', async () => {
    const review = makeWordSessionState(2, {
      session: makeSession({ kind: 'review', title: '' }),
    });
    delete review.nextChapterId;
    const { host } = mountSession(review);
    await flushPromises();
    await finishWithOneMistake(host);

    expect(byText(host, 'Next chapter')).toBeUndefined();
    byText(host, 'Practice the wrong words again (1)')?.click();
    await flushPromises();
    expect(PracticeApi.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'errors', mode: 'dictation', wordKeys: ['apple'] }),
    );
  });

  it('next chapter and back to the word book', async () => {
    const { host, push, router } = mountSession(makeWordSessionState(2));
    const replace = vi.spyOn(router, 'replace');
    await flushPromises();
    await finishWithOneMistake(host);

    byText(host, 'Next chapter')?.click();
    await flushPromises();
    expect(PracticeApi.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'chapter', chapterId: 102, bookId: 1, mode: 'dictation' }),
    );
    expect(replace).toHaveBeenCalledWith('/practice/session/words?session=7');
    byText(host, 'Back to the word book')?.click();
    await flushPromises();
    expect(push).toHaveBeenCalledWith('/practice/books/1');
  });

  it('the next chapter opens its unfinished session instead of a new one (R-words-7)', async () => {
    const book = makeBookDetail(3);
    const second = book.chapters[1];
    if (second) Object.assign(second, { unfinishedSessionId: 42, unfinishedCompleted: 30 });
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book });
    const { host, router } = mountSession(makeWordSessionState(2));
    const replace = vi.spyOn(router, 'replace');
    await flushPromises();
    await finishWithOneMistake(host);

    byText(host, 'Next chapter')?.click();
    await flushPromises();
    expect(PracticeApi.getBook).toHaveBeenCalledWith(1);
    expect(PracticeApi.startSession).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith('/practice/session/words?session=42');
  });

  it('a failed follow-up session is explained on the summary', async () => {
    vi.mocked(PracticeApi.startSession).mockRejectedValue(new ApiError('', 409, 'all_mastered'));
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();
    await finishWithOneMistake(host);

    byText(host, 'Next chapter')?.click();
    await flushPromises();
    expect(text(host, '.word-session-summary__error')).toContain('already mastered');
  });

  it('a session completed earlier opens on its summary without completing it again', async () => {
    const state = makeWordSessionState(1, {
      session: makeSession({ isCompleted: true, activeMs: 125_000 }),
      answered: [{ wordKey: 'apple', mode: 'dictation', isCorrect: true, wordOutcome: 'correct' }],
    });
    const { host } = mountSession(state);
    await flushPromises();

    expect(text(host, '.word-session-summary__title')).toBe('Session complete');
    expect(text(host, '.word-session-summary__stat:last-child dd')).toBe('2 min');
    expect(apiRequest).not.toHaveBeenCalled();
    expect(PracticeApi.patchSession).not.toHaveBeenCalled();
    expect(speech.plays).toEqual([]);
  });
});
