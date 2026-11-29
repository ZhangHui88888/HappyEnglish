import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { nextTick } from 'vue';
import { resetOverlayCloseStackForTests } from 'src/composables/useOverlayCloseStack';
import type { WordSessionState } from 'src/models/practice';
import WordSessionView from 'src/pages/practice-session/words/WordSessionView.vue';
import type * as ApiClientModule from 'src/services/api-client';
import { ApiError, apiRequest } from 'src/services/api-client';
import { PracticeApi, practiceSpeechUrl } from 'src/services/practice-api';
import { releaseRun } from 'src/services/practice/shared/active-runs';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';
import { useVocabularyStore } from 'src/stores/vocabulary';
import { toLocalDate } from 'src/utils/practice-dates';
import {
  makeBookDetail,
  makeLearnerState,
  makeSession,
  makeWordSessionState,
} from './practice-fixtures';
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
vi.mock('src/pages/practice-session/shared/settings/PracticeSettingsDialog.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'SettingsDialogStub',
      props: { visible: Boolean },
      emits: ['update:visible'],
      setup:
        (props, { emit }) =>
        () =>
          props.visible
            ? h('button', { class: 'settings-stub', onClick: () => emit('update:visible', false) })
            : null,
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

function press(key: string, init: KeyboardEventInit = {}): void {
  const target = document.activeElement ?? document.body;
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
  );
}

const text = (root: ParentNode, selector: string): string =>
  root.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const byLabel = (root: ParentNode, label: string): HTMLButtonElement | null =>
  root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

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

async function passTime(ms: number): Promise<void> {
  await flushPromises();
  vi.advanceTimersByTime(ms);
  await flushPromises();
}

/** The button of a picker popover whose label (without its hint) is `label`. */
const pickerItem = (label: string): HTMLButtonElement | undefined =>
  [...document.body.querySelectorAll<HTMLButtonElement>('.word-picker-list__item')].find(
    (item) => text(item, '.word-picker-list__label') === label,
  );

const drawerRows = (): Array<{ word: string; status: string }> =>
  [...document.body.querySelectorAll('.word-list-drawer__row')].map((row) => ({
    word: text(row, '.practice-word-row__headword'),
    status: text(row, '.word-list-drawer__status'),
  }));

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
  vi.mocked(PracticeApi.setMastery).mockResolvedValue({ state: makeLearnerState() });
  vi.mocked(PracticeApi.setFavorite).mockResolvedValue({
    state: makeLearnerState({ isFavorite: true }),
  });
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

describe('word session — toolbar', () => {
  it('switching the mode starts the same chapter in that mode and replaces the session', async () => {
    const { host, router } = mountSession(makeWordSessionState(3));
    const replace = vi.spyOn(router, 'replace');
    await flushPromises();

    byLabel(host, 'Practice mode')?.click();
    await flushPromises();
    expect(pickerItem('Dictation')?.disabled).toBe(true);
    expect(pickerItem('Dictation')?.getAttribute('aria-current')).toBe('true');
    pickerItem('Recall spelling')?.click();
    await flushPromises();

    expect(PracticeApi.startSession).toHaveBeenCalledWith({
      kind: 'chapter',
      mode: 'recall',
      chapterId: 101,
      bookId: 1,
      localDate: toLocalDate(),
      shuffle: false,
      dailyLimit: 100,
    });
    expect(replace).toHaveBeenCalledWith('/practice/session/words?session=7');
    expect(usePracticePreferencesStore().preferences.lastWordMode).toBe('recall');
  });

  it('a switch sends the queued answers before it creates the next session (R-words-6)', async () => {
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();
    typeInto(host, 'apple');
    await passTime(800);
    expect(PracticeApi.postAttempts).not.toHaveBeenCalled();

    byLabel(host, 'Practice mode')?.click();
    await flushPromises();
    pickerItem('Recall spelling')?.click();
    await flushPromises();
    const attemptOrder = vi.mocked(PracticeApi.postAttempts).mock.invocationCallOrder[0] ?? 0;
    const startOrder = vi.mocked(PracticeApi.startSession).mock.invocationCallOrder[0] ?? 0;
    expect(attemptOrder).toBeGreaterThan(0);
    expect(attemptOrder).toBeLessThan(startOrder);
  });

  it('a chapter with an unfinished session opens that session (R-words-7)', async () => {
    const book = makeBookDetail(3);
    const second = book.chapters[1];
    if (second) {
      Object.assign(second, {
        unfinishedSessionId: 55,
        unfinishedCompleted: 30,
        unfinishedTotal: 48,
      });
    }
    vi.mocked(PracticeApi.getBook).mockResolvedValue({ book });
    const { host, router } = mountSession(makeWordSessionState(3));
    const replace = vi.spyOn(router, 'replace');
    await flushPromises();

    byLabel(host, 'Switch chapter')?.click();
    await flushPromises();
    const item = pickerItem('Chapter 2');
    expect(item?.textContent).toContain('Unfinished 30/48');
    item?.click();
    await flushPromises();
    expect(PracticeApi.startSession).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith('/practice/session/words?session=55');
  });

  it('a review cannot switch to walkman', async () => {
    const state = makeWordSessionState(2, { session: makeSession({ kind: 'review', title: '' }) });
    const { host } = mountSession(state);
    await flushPromises();

    expect(text(host, '.practice-session-shell__title')).toBe('Review');
    byLabel(host, 'Practice mode')?.click();
    await flushPromises();
    expect(pickerItem('Walkman')?.disabled).toBe(true);
    expect(pickerItem('Smart mode')?.disabled).toBe(false);
    expect(byLabel(host, 'Switch chapter')).toBeNull();
  });

  it('the chapter switcher loads the book and starts the chosen chapter', async () => {
    const { host, router } = mountSession(makeWordSessionState(3));
    const replace = vi.spyOn(router, 'replace');
    await flushPromises();

    byLabel(host, 'Switch chapter')?.click();
    await flushPromises();
    expect(PracticeApi.getBook).toHaveBeenCalledWith(1);
    const labels = [...document.body.querySelectorAll('.word-picker-list__label')].map(
      (label) => label.textContent,
    );
    expect(labels).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3']);
    pickerItem('Chapter 2')?.click();
    await flushPromises();

    expect(PracticeApi.startSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'chapter', mode: 'dictation', chapterId: 102, bookId: 1 }),
    );
    expect(replace).toHaveBeenCalledWith('/practice/session/words?session=7');
  });

  it('a failed switch is shown inline', async () => {
    vi.mocked(PracticeApi.startSession).mockRejectedValue(new ApiError('', 409, 'all_mastered'));
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();

    byLabel(host, 'Practice mode')?.click();
    await flushPromises();
    pickerItem('Recall spelling')?.click();
    await flushPromises();
    expect(text(host, '.word-session-notices')).toContain('already mastered');
  });

  it('opens the practice settings and the immersive mode', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    expect(document.querySelector('.settings-stub')).toBeNull();
    byLabel(host, 'Practice settings')?.click();
    await nextTick();
    expect(host.querySelector('.settings-stub')).not.toBeNull();

    byLabel(host, 'Immersive mode')?.click();
    await nextTick();
    expect(host.querySelector('.practice-session-shell--immersive')).not.toBeNull();
    expect(byLabel(host, 'Leave immersive mode')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('Escape closes the word list before it leaves the immersive mode', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();
    const escape = () =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));

    byLabel(host, 'Immersive mode')?.click();
    await nextTick();
    byLabel(host, 'Word list')?.click();
    await flushPromises();
    expect(byLabel(host, 'Word list')?.getAttribute('aria-pressed')).toBe('true');

    escape();
    await flushPromises();
    expect(byLabel(host, 'Word list')?.getAttribute('aria-pressed')).toBe('false');
    expect(host.querySelector('.practice-session-shell--immersive')).not.toBeNull();
    escape();
    await nextTick();
    expect(host.querySelector('.practice-session-shell--immersive')).toBeNull();
  });
});

describe('word session — word list and actions', () => {
  it('Ctrl+L opens the word list; pending spellings stay masked until “show words”', async () => {
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();

    typeInto(host, 'apple');
    await passTime(800);
    press('L', { ctrlKey: true });
    await flushPromises();
    expect(drawerRows()).toEqual([
      { word: 'apple', status: 'Right' },
      { word: '••••', status: 'To do' },
      { word: '••••', status: 'To do' },
    ]);
    expect(text(document.body, '.word-list-drawer__count')).toBe('1 of 3 done');

    byText(document.body, 'Show words')?.click();
    await nextTick();
    expect(drawerRows().map((row) => row.word)).toEqual(['apple', 'river', 'bright']);
  });

  it('each row of the word list saves its word or marks it known', async () => {
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();
    typeInto(host, 'apple');
    await passTime(800);
    byLabel(host, 'Word list')?.click();
    await flushPromises();

    const firstRow = () => document.body.querySelector('.word-list-drawer__row');
    const rowButton = (label: string) =>
      firstRow()?.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    rowButton('Save word')?.click();
    await flushPromises();
    expect(PracticeApi.setFavorite).toHaveBeenCalledWith(
      expect.objectContaining({ wordKey: 'apple', favorite: true }),
    );
    expect(rowButton('Saved')?.getAttribute('aria-pressed')).toBe('true');

    rowButton('Mark as known')?.click();
    await flushPromises();
    // Nothing is sent while the mark can still be undone (R-words-1).
    expect(PracticeApi.setMastery).not.toHaveBeenCalled();
    expect(rowButton('Known')?.getAttribute('aria-pressed')).toBe('true');
    expect(drawerRows()[0]).toEqual({ word: 'apple', status: 'Right' });

    // Taking it back while it waits only cancels it.
    rowButton('Known')?.click();
    await flushPromises();
    expect(PracticeApi.setMastery).not.toHaveBeenCalled();
    expect(rowButton('Mark as known')?.getAttribute('aria-pressed')).toBe('false');

    // Once its undo is gone the mark is sent; taking it back then is an explicit un-mark.
    rowButton('Mark as known')?.click();
    await passTime(6000);
    expect(PracticeApi.setMastery).toHaveBeenCalledWith({ wordKey: 'apple', mastered: true });
    expect(useVocabularyStore().isMastered(1001)).toBe(true);
    rowButton('Known')?.click();
    await flushPromises();
    expect(PracticeApi.setMastery).toHaveBeenLastCalledWith({ wordKey: 'apple', mastered: false });
    expect(useVocabularyStore().isMastered(1001)).toBe(false);
    expect(rowButton('Mark as known')?.getAttribute('aria-pressed')).toBe('false');
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/river');
  });

  it('shows the IPA of the reader’s accent in the word list (W-10)', async () => {
    useReaderStore().wordPronunciation = 'en-US';
    const state = makeWordSessionState(2, { session: makeSession({ mode: 'read_choice' }) });
    const [apple] = state.words;
    if (apple) Object.assign(apple, { phoneticUk: '/ˈæp(ə)l/', phoneticUs: '/ˈæpəl/' });
    const { host } = mountSession(state);
    await flushPromises();

    byLabel(host, 'Word list')?.click();
    await flushPromises();
    expect(text(document.body, '.word-list-drawer__row .practice-word-row__phonetic')).toBe(
      '/ˈæpəl/',
    );
  });

  it('Escape closes the word list and gives the focus back to the answer input (W-12)', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();
    const input = host.querySelector<HTMLInputElement>('input.word-answer-input');

    press('L', { ctrlKey: true });
    await flushPromises();
    (document.activeElement as HTMLElement | null)?.blur();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await flushPromises();
    expect(document.activeElement).toBe(input);
  });

  it('read-choice never masks the word list', async () => {
    const state = makeWordSessionState(2, { session: makeSession({ mode: 'read_choice' }) });
    const { host } = mountSession(state);
    await flushPromises();

    byLabel(host, 'Word list')?.click();
    await flushPromises();
    expect(drawerRows().map((row) => row.word)).toEqual(['apple', 'river']);
    expect(byText(document.body, 'Show words')).toBeUndefined();
  });

  it('undo of a mark known sends nothing and gives the focus back (R-words-1, W-12)', async () => {
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();

    typeInto(host, 'aple');
    press('Enter');
    press('ArrowDown');
    await flushPromises();
    press('ArrowRight', { ctrlKey: true });
    await flushPromises();

    expect(speech.plays.at(-1)).toBe('/speech/en-GB/bright');
    expect(text(host, '.word-session-notices')).toContain('“river” is marked as known.');
    expect(PracticeApi.setMastery).not.toHaveBeenCalled();

    byText(host, 'Undo')?.click();
    await passTime(10_000);
    expect(PracticeApi.setMastery).not.toHaveBeenCalled();
    const metas = vi.mocked(PracticeApi.patchSession).mock.calls.map(([, patch]) => patch.meta);
    expect(metas.filter(Boolean)).toEqual([]);
    expect(document.activeElement).toBe(host.querySelector('input.word-answer-input'));
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/bright');
    byLabel(host, 'Word list')?.click();
    await flushPromises();
    expect(drawerRows()[1]).toEqual({ word: '••••', status: 'To do' });
  });

  it('sends a mark once its undo is gone, after the queued answers (R-words-1)', async () => {
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();

    typeInto(host, 'aple');
    press('Enter');
    press('ArrowDown');
    await flushPromises();
    press('ArrowRight', { ctrlKey: true });
    await passTime(5999);
    expect(PracticeApi.setMastery).not.toHaveBeenCalled();
    await passTime(1);

    expect(PracticeApi.setMastery).toHaveBeenCalledWith({ wordKey: 'river', mastered: true });
    const attemptOrder = vi.mocked(PracticeApi.postAttempts).mock.invocationCallOrder[0] ?? 0;
    const masteryOrder = vi.mocked(PracticeApi.setMastery).mock.invocationCallOrder[0] ?? 0;
    expect(attemptOrder).toBeLessThan(masteryOrder);
    expect(PracticeApi.patchSession).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ meta: { knownWordKeys: ['river'] } }),
    );
    // The reader's vocabulary follows the mastery the server applied (W3 fix list 1).
    expect(useVocabularyStore().isMastered(1002)).toBe(true);
    expect(text(host, '.word-session-notices')).toBe('');
  });

  it('a waiting mark goes out when the session is left', async () => {
    const { router } = mountSession(makeWordSessionState(3));
    await flushPromises();

    press('ArrowRight', { ctrlKey: true });
    await flushPromises();
    await router.push('/practice');
    mounted.splice(0).forEach((entry) => entry.unmount());
    await flushPromises();
    expect(PracticeApi.setMastery).toHaveBeenCalledWith({ wordKey: 'apple', mastered: true });
  });

  it('a waiting mark goes out before the summary is saved', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    press('ArrowRight', { ctrlKey: true });
    await flushPromises();
    expect(PracticeApi.setMastery).not.toHaveBeenCalled();
    typeInto(host, 'river');
    await passTime(800);
    expect(text(host, '.word-session-summary__title')).toBe('Session complete');
    expect(PracticeApi.setMastery).toHaveBeenCalledWith({ wordKey: 'apple', mastered: true });
    const masteryOrder = vi.mocked(PracticeApi.setMastery).mock.invocationCallOrder[0] ?? 0;
    const completion = vi
      .mocked(PracticeApi.patchSession)
      .mock.calls.findIndex(([, patch]) => patch.isCompleted === true);
    const completionOrder =
      vi.mocked(PracticeApi.patchSession).mock.invocationCallOrder[completion] ?? 0;
    expect(masteryOrder).toBeLessThan(completionOrder);
  });

  it('saves the current word into the saved words and the review', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();

    press('Q', { ctrlKey: true });
    await flushPromises();
    expect(PracticeApi.setFavorite).toHaveBeenCalledWith({
      wordKey: 'apple',
      favorite: true,
      addToReview: true,
      localDate: toLocalDate(),
    });
    expect(byLabel(host, 'Saved')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('Ctrl+I and Ctrl+Y toggle the example and the IPA hint', async () => {
    const { host } = mountSession(makeWordSessionState(2));
    await flushPromises();
    const display = () => usePracticePreferencesStore().preferences.display;

    expect(host.querySelector('.word-example-line')).not.toBeNull();
    press('I', { ctrlKey: true });
    await nextTick();
    expect(display().showExample).toBe(false);
    expect(host.querySelector('.word-example-line')).toBeNull();

    press('Y', { ctrlKey: true });
    await nextTick();
    expect(display().showPhonetic).toBe(true);
    expect(text(host, '.word-typed-step__hint')).toBe('/ˈapple/');
    expect(byLabel(host, 'IPA')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('ArrowUp shows the previous word read-only', async () => {
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();
    expect(byLabel(host, 'Previous word')?.disabled).toBe(true);

    typeInto(host, 'apple');
    await passTime(800);
    press('ArrowUp');
    await nextTick();
    expect(text(host, '.word-previous-panel__title')).toBe('Previous word');
    expect(text(host, '.word-previous-panel .word-reveal-panel__word')).toBe('app·le');
    expect(text(host, '.word-previous-panel__verdict')).toBe('Correct');
  });

  it('the look back shows and plays only the previous word, then gives the step back', async () => {
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();
    typeInto(host, 'apple');
    await passTime(800);
    expect(speech.plays).toEqual(['/speech/en-GB/apple', '/speech/en-GB/river']);
    typeInto(host, 'ri');

    // Opening it reads the previous word out and hides the current step.
    press('ArrowUp');
    await flushPromises();
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/apple');
    expect(host.querySelector('.word-step-area__stage')).toBeNull();
    expect(host.querySelector('input.word-answer-input')).toBeNull();
    expect(document.activeElement?.classList.contains('word-previous-panel__close')).toBe(true);
    expect(byLabel(host, 'Previous word')?.getAttribute('aria-pressed')).toBe('true');
    expect(byLabel(host, 'I don’t know')?.disabled).toBe(true);
    expect(byLabel(host, 'Mark as known')?.disabled).toBe(true);
    expect(byLabel(host, 'Save word')?.disabled).toBe(true);

    // The replay key and both accents play the previous word; step keys do nothing.
    const before = speech.plays.length;
    document.body.focus();
    (document.activeElement as HTMLElement | null)?.blur();
    press('Tab');
    byLabel(host, 'Play the American pronunciation')?.click();
    press('ArrowDown');
    press('ArrowRight', { ctrlKey: true });
    await flushPromises();
    expect(speech.plays.slice(before)).toEqual(['/speech/en-GB/apple', '/speech/en-US/apple']);
    expect(text(host, '.word-previous-panel .word-reveal-panel__word')).toBe('app·le');
    expect(PracticeApi.setMastery).not.toHaveBeenCalled();

    // Nothing moves on while it is open; Enter closes it and the step's word is read again.
    await passTime(10_000);
    expect(host.querySelector('.word-previous-panel')).not.toBeNull();
    press('Enter');
    await flushPromises();
    expect(host.querySelector('.word-previous-panel')).toBeNull();
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/river');
    const input = host.querySelector<HTMLInputElement>('input.word-answer-input');
    expect(input?.value).toBe('ri');
    expect(document.activeElement).toBe(input);

    await passTime(3000);
    expect(
      vi.mocked(PracticeApi.postAttempts).mock.calls.flatMap(([, batch]) => batch.attempts),
    ).toEqual([expect.objectContaining({ wordKey: 'apple', isCorrect: true })]);
  });

  it('ArrowUp does nothing before the first answer', async () => {
    const { host } = mountSession(makeWordSessionState(3));
    await flushPromises();
    press('ArrowUp');
    await flushPromises();
    expect(host.querySelector('.word-previous-panel')).toBeNull();
    expect(host.querySelector('input.word-answer-input')).not.toBeNull();
    expect(speech.plays).toEqual(['/speech/en-GB/apple']);

    // The keys of the step still work.
    typeInto(host, 'apple');
    await passTime(800);
    expect(speech.plays.at(-1)).toBe('/speech/en-GB/river');
  });
});
