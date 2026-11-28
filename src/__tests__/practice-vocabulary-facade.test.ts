import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import WordCardPopover from 'src/components/novel/WordCardPopover.vue';
import type { DictionaryEntry } from 'src/models/learning';
import type { LearnerWordState } from 'src/models/practice';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useVocabularyStore } from 'src/stores/vocabulary';
import { toLocalDate } from 'src/utils/practice-dates';
import { makeLearnerState } from './practice-fixtures';
import { flushPromises, mountPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
vi.mock('primevue/popover', () => ({
  default: defineComponent({
    setup(_, { slots }) {
      return () => h('div', slots.default?.());
    },
  }),
}));

const STORAGE_KEY = 'happyenglish-vocabulary-preferences';
const UPLOADED_KEY = 'happyenglish-vocabulary-mastery-uploaded-v1';

const importIds = vi.mocked(PracticeApi.importMasteredEntryIds);
const getIds = vi.mocked(PracticeApi.getMasteredEntryIds);
const setMastery = vi.mocked(PracticeApi.setMastery);
const getWordStates = vi.mocked(PracticeApi.getWordStates);
const setFavorite = vi.mocked(PracticeApi.setFavorite);

const networkError = () => new ApiError('', 0, 'network');
const saveLocal = (value: object) => localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
const readLocal = () =>
  JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as {
    masteredIds?: number[];
    pendingMastery?: Array<{ entryId: number; mastered: boolean }>;
  };
const markUploaded = () => localStorage.setItem(UPLOADED_KEY, 'true');
/** A new Pinia is what a page reload gives the store: it starts again from localStorage. */
const reloadStore = () => {
  setActivePinia(createPinia());
  return useVocabularyStore();
};
const practiceCalls = () =>
  Object.values(PracticeApi).reduce((count, fn) => count + vi.mocked(fn).mock.calls.length, 0);
const callOrder = (mock: { mock: { invocationCallOrder: number[] } }) =>
  mock.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
const masteryState = (overrides: Partial<LearnerWordState> = {}) => ({
  state: makeLearnerState(overrides),
});

beforeEach(() => {
  vi.resetAllMocks();
  importIds.mockResolvedValue({ imported: 0 });
  getIds.mockResolvedValue({ entryIds: [] });
  setMastery.mockResolvedValue(masteryState({ isMastered: true }));
  getWordStates.mockResolvedValue({ states: [] });
  setFavorite.mockResolvedValue({ state: makeLearnerState({ isFavorite: true }) });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('vocabulary store facade over the local server', () => {
  it('sends nothing on creation or before hydrate', async () => {
    saveLocal({ ieltsEnabled: true, masteredIds: [5] });
    const store = useVocabularyStore();

    store.setMastered(9, true);
    store.setMastered(5, false);
    await flushPromises();

    expect(store.isMastered(9)).toBe(true);
    expect(store.isMastered(5)).toBe(false);
    expect(practiceCalls()).toBe(0);
  });

  it('uploads the browser list on the first run, then takes the server list', async () => {
    saveLocal({ ieltsEnabled: true, masteredIds: [5, 9] });
    getIds.mockResolvedValue({ entryIds: [5, 9, 12] });
    const store = useVocabularyStore();

    await store.hydrate();

    expect(importIds).toHaveBeenCalledWith([5, 9]);
    expect(callOrder(importIds)).toBeLessThan(callOrder(getIds));
    expect(localStorage.getItem(UPLOADED_KEY)).not.toBeNull();
    expect(store.isMastered(12)).toBe(true);
    expect(readLocal().masteredIds).toEqual([5, 9, 12]);
    expect(setMastery).not.toHaveBeenCalled();
  });

  it('does not upload again once the key is set, and the server list wins', async () => {
    markUploaded();
    saveLocal({ ieltsEnabled: true, masteredIds: [5] });
    getIds.mockResolvedValue({ entryIds: [7] });
    const store = useVocabularyStore();

    await store.hydrate();

    expect(importIds).not.toHaveBeenCalled();
    expect(store.isMastered(5)).toBe(false);
    expect(store.isMastered(7)).toBe(true);
  });

  it('uploads a long list in batches the server accepts', async () => {
    const ids = Array.from({ length: 20_001 }, (_unused, index) => index + 1);
    saveLocal({ ieltsEnabled: true, masteredIds: ids });
    const store = useVocabularyStore();

    await store.hydrate();

    expect(importIds.mock.calls.map(([batch]) => batch.length)).toEqual([20_000, 1]);
    expect(localStorage.getItem(UPLOADED_KEY)).not.toBeNull();
  });

  it('keeps the browser list and the key absent when the upload fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    saveLocal({ ieltsEnabled: false, masteredIds: [5, 9] });
    importIds.mockRejectedValue(networkError());
    const store = useVocabularyStore();

    await expect(store.hydrate()).resolves.toBeUndefined();

    expect(getIds).not.toHaveBeenCalled();
    expect(localStorage.getItem(UPLOADED_KEY)).toBeNull();
    expect(readLocal()).toMatchObject({ ieltsEnabled: false, masteredIds: [5, 9] });
    expect(store.isMastered(9)).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);

    store.setMastered(3, true);
    await flushPromises();
    expect(setMastery).not.toHaveBeenCalled();
    expect(readLocal().pendingMastery).toEqual([{ entryId: 3, mastered: true }]);
  });

  it('never rejects when the download fails, and keeps the browser list', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    markUploaded();
    saveLocal({ ieltsEnabled: true, masteredIds: [5] });
    getIds.mockRejectedValue(new ApiError('boom', 500, 'internal_error'));
    const store = useVocabularyStore();

    await expect(store.hydrate()).resolves.toBeUndefined();

    expect(store.isMastered(5)).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('synchronises only once however often hydrate is called', async () => {
    saveLocal({ ieltsEnabled: true, masteredIds: [5] });
    const store = useVocabularyStore();

    await Promise.all([store.hydrate(), store.hydrate()]);
    await store.hydrate();

    expect(importIds).toHaveBeenCalledTimes(1);
    expect(getIds).toHaveBeenCalledTimes(1);
  });

  it('changes mastery synchronously and sends the change after a successful hydrate', async () => {
    markUploaded();
    getIds.mockResolvedValue({ entryIds: [5] });
    const store = useVocabularyStore();
    await store.hydrate();
    let answer: (value: { state: LearnerWordState }) => void = () => undefined;
    setMastery.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );

    store.setMastered(3, true);

    expect(store.isMastered(3)).toBe(true);
    expect(readLocal().pendingMastery).toEqual([{ entryId: 3, mastered: true }]);
    await flushPromises();
    expect(setMastery).toHaveBeenCalledWith({ entryId: 3, mastered: true });
    answer(masteryState({ isMastered: true }));
    await flushPromises();
    expect(readLocal().pendingMastery).toEqual([]);
  });

  it('mirrors mastery the server already applied without sending it again', async () => {
    markUploaded();
    getIds.mockResolvedValue({ entryIds: [5, 6] });
    const store = useVocabularyStore();
    await store.hydrate();

    store.applyServerMastery([7, 8], true);
    store.applyServerMastery([5], false);
    store.applyServerMastery([], true);
    await flushPromises();

    expect([5, 6, 7, 8].map((id) => store.isMastered(id))).toEqual([false, true, true, true]);
    expect(setMastery).not.toHaveBeenCalled();
    expect(readLocal().masteredIds).toEqual([6, 7, 8]);
  });

  it('reports a mastery change as pending until the server confirms it', async () => {
    markUploaded();
    const store = useVocabularyStore();
    await store.hydrate();
    setMastery.mockRejectedValueOnce(networkError());
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    store.setMastered(11, true);
    expect(store.isMasteryPending(11)).toBe(true);
    await flushPromises();
    expect(store.isMasteryPending(11)).toBe(true);

    store.setMastered(12, true);
    await flushPromises();
    expect(store.isMasteryPending(12)).toBe(false);
    expect(store.isMasteryPending(99)).toBe(false);
  });

  it('drops a queued change the server has since overridden', async () => {
    markUploaded();
    saveLocal({
      ieltsEnabled: true,
      masteredIds: [],
      pendingMastery: [{ entryId: 9, mastered: true }],
    });
    getIds.mockResolvedValue({ entryIds: [] });
    const store = reloadStore();

    store.applyServerMastery([9], false);
    await store.hydrate();

    expect(store.isMastered(9)).toBe(false);
    expect(setMastery).not.toHaveBeenCalled();
    expect(readLocal().pendingMastery).toEqual([]);
  });

  it('sends changes in order and skips the ones a newer change replaced', async () => {
    markUploaded();
    const store = useVocabularyStore();
    await store.hydrate();

    store.setMastered(3, true);
    store.setMastered(3, false);
    store.setMastered(4, true);
    await flushPromises();

    expect(setMastery.mock.calls.map(([input]) => input)).toEqual([
      { entryId: 3, mastered: false },
      { entryId: 4, mastered: true },
    ]);
    expect(store.isMastered(3)).toBe(false);
  });

  it('keeps a failed change pending and replays it on the next start', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    markUploaded();
    const store = useVocabularyStore();
    await store.hydrate();
    setMastery.mockRejectedValueOnce(networkError());

    store.setMastered(7, true);
    await flushPromises();

    expect(readLocal().pendingMastery).toEqual([{ entryId: 7, mastered: true }]);
    expect(warn).toHaveBeenCalledTimes(1);

    setMastery.mockClear();
    getIds.mockResolvedValue({ entryIds: [] });
    const callsBefore = practiceCalls();
    const restarted = reloadStore();
    expect(restarted.isMastered(7)).toBe(true);
    expect(practiceCalls()).toBe(callsBefore);

    await restarted.hydrate();

    expect(setMastery).toHaveBeenCalledWith({ entryId: 7, mastered: true });
    expect(restarted.isMastered(7)).toBe(true);
    expect(readLocal().pendingMastery).toEqual([]);
  });

  it('merges changes the server still does not take into the downloaded list', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    markUploaded();
    saveLocal({
      ieltsEnabled: true,
      masteredIds: [7],
      pendingMastery: [
        { entryId: 7, mastered: true },
        { entryId: 5, mastered: false },
      ],
    });
    getIds.mockResolvedValue({ entryIds: [5, 9] });
    setMastery.mockRejectedValue(networkError());
    const store = useVocabularyStore();

    await store.hydrate();

    expect(store.isMastered(7)).toBe(true);
    expect(store.isMastered(5)).toBe(false);
    expect(store.isMastered(9)).toBe(true);
    expect(setMastery).toHaveBeenCalledTimes(1);
    expect(readLocal().pendingMastery).toEqual([
      { entryId: 7, mastered: true },
      { entryId: 5, mastered: false },
    ]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('drops a pending change the server refuses', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    markUploaded();
    saveLocal({ ieltsEnabled: true, pendingMastery: [{ entryId: 404, mastered: true }] });
    getIds.mockResolvedValue({ entryIds: [] });
    setMastery.mockRejectedValue(new ApiError('', 404, 'word_not_found'));
    const store = useVocabularyStore();

    await store.hydrate();

    expect(setMastery).toHaveBeenCalledWith({ entryId: 404, mastered: true });
    expect(readLocal().pendingMastery).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('ignores damaged pending entries in the saved value', () => {
    saveLocal({
      ieltsEnabled: true,
      masteredIds: [1, 'x', -2],
      pendingMastery: [
        { entryId: 0, mastered: true },
        { entryId: 3 },
        'x',
        { entryId: 4, mastered: false },
      ],
    });
    const store = useVocabularyStore();

    store.setMastered(1, true);

    expect(readLocal()).toMatchObject({
      masteredIds: [1],
      pendingMastery: [
        { entryId: 4, mastered: false },
        { entryId: 1, mastered: true },
      ],
    });
  });
});

const entry: DictionaryEntry = {
  id: 42,
  headword: 'Eye',
  matchedForm: 'eyes',
  phoneticUk: 'ai',
  partsOfSpeech: ['n'],
  definitionZh: 'n. 眼睛',
  tags: ['ielts'],
  isIelts: true,
  audio: [],
};

describe('word card learning actions', () => {
  let unmount: (() => void) | undefined;

  const mountCard = async (locale?: string) => {
    const mounted = mountPractice(WordCardPopover, {
      props: { entry, word: 'eyes', loading: false },
      ...(locale ? { locale } : {}),
    });
    unmount = mounted.unmount;
    await flushPromises();
    return mounted.host;
  };
  const saveButton = (host: HTMLElement) =>
    host.querySelector<HTMLButtonElement>('.word-card__favorite')!;
  const masteryButton = (host: HTMLElement) =>
    host.querySelector<HTMLButtonElement>('.word-card__mastery')!;

  afterEach(() => {
    unmount?.();
    unmount = undefined;
  });

  it('loads the saved state by word key and toggles it on the server', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    getWordStates.mockResolvedValue({ states: [makeLearnerState({ wordKey: 'eye' })] });
    setFavorite.mockResolvedValueOnce({
      state: makeLearnerState({ wordKey: 'eye', isFavorite: true }),
    });
    const host = await mountCard();
    const button = saveButton(host);

    expect(getWordStates).toHaveBeenCalledWith(['eye']);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.textContent?.trim()).toBe('Save word');

    button.click();
    await flushPromises();

    expect(setFavorite).toHaveBeenCalledWith({
      entryId: 42,
      favorite: true,
      addToReview: true,
      localDate: toLocalDate(),
    });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.textContent?.trim()).toBe('Saved');

    setFavorite.mockResolvedValueOnce({ state: makeLearnerState({ wordKey: 'eye' }) });
    button.click();
    await flushPromises();

    expect(setFavorite).toHaveBeenLastCalledWith({
      entryId: 42,
      favorite: false,
      addToReview: true,
      localDate: toLocalDate(),
    });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(warn.mock.calls.filter(([message]) => String(message).includes('[intlify]'))).toEqual(
      [],
    );
  });

  it('shows a word that is already saved as saved', async () => {
    getWordStates.mockResolvedValue({
      states: [makeLearnerState({ wordKey: 'eye', isFavorite: true })],
    });
    const host = await mountCard('zh-CN');

    expect(saveButton(host).getAttribute('aria-pressed')).toBe('true');
    expect(saveButton(host).textContent?.trim()).toBe('已加入生词本');
  });

  it('follows the "add saved words to review" preference', async () => {
    usePracticePreferencesStore().update('review', { addFavoritesToReview: false });
    const host = await mountCard();

    saveButton(host).click();
    await flushPromises();

    expect(setFavorite).toHaveBeenCalledWith(expect.objectContaining({ addToReview: false }));
  });

  it('keeps the button busy until the saved state has loaded', async () => {
    let answer: (value: { states: LearnerWordState[] }) => void = () => undefined;
    getWordStates.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const host = await mountCard();

    expect(saveButton(host).disabled).toBe(true);
    expect(saveButton(host).getAttribute('aria-busy')).toBe('true');

    answer({ states: [] });
    await flushPromises();

    expect(saveButton(host).disabled).toBe(false);
    expect(saveButton(host).getAttribute('aria-busy')).toBe('false');
  });

  it('shows a failed save inline and keeps the old state', async () => {
    setFavorite.mockRejectedValue(new ApiError('', 404, 'word_not_found'));
    const host = await mountCard();

    saveButton(host).click();
    await flushPromises();

    expect(saveButton(host).getAttribute('aria-pressed')).toBe('false');
    expect(host.querySelector('.word-card__alert')?.textContent?.trim()).toBe(
      'This word could not be found in the dictionary.',
    );
  });

  it('shows a failed state request inline and still lets the word be saved', async () => {
    getWordStates.mockRejectedValue(networkError());
    const host = await mountCard();

    expect(host.querySelector('.word-card__alert')?.textContent?.trim()).toBe(
      'Cannot reach the server. Make sure the HappyEnglish API is running, then try again.',
    );
    expect(saveButton(host).disabled).toBe(false);

    saveButton(host).click();
    await flushPromises();

    expect(setFavorite).toHaveBeenCalledWith(expect.objectContaining({ favorite: true }));
    expect(host.querySelector('.word-card__alert')).toBeNull();
  });

  it('sends a mastery toggle from the card once the store is synchronised', async () => {
    markUploaded();
    await useVocabularyStore().hydrate();
    const host = await mountCard();

    masteryButton(host).click();
    await flushPromises();

    expect(masteryButton(host).getAttribute('aria-pressed')).toBe('true');
    expect(masteryButton(host).textContent?.trim()).toBe('Known');
    expect(setMastery).toHaveBeenCalledWith({ entryId: 42, mastered: true });
  });

  it('says a change applies to every word book only once the local server confirmed it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    markUploaded();
    await useVocabularyStore().hydrate();
    setMastery.mockRejectedValueOnce(networkError());
    const host = await mountCard();
    const hint = () => host.querySelector('.word-card__learning-hint')?.textContent?.trim();
    expect(hint()).toBe('Marking as known applies to this word in every word book');

    // The server could not be reached: the change waits in this browser.
    masteryButton(host).click();
    await flushPromises();
    expect(masteryButton(host).getAttribute('aria-pressed')).toBe('true');
    expect(hint()).toBe(
      'Not synced with the local server yet; until then the change only applies in this browser.',
    );

    // The next changes reach it.
    masteryButton(host).click();
    await flushPromises();
    expect(hint()).toBe('Marking as known applies to this word in every word book');
    masteryButton(host).click();
    await flushPromises();
    expect(hint()).toBe('Applied to every word book; no longer highlighted while reading');
  });

  it('shows a browser storage failure in the language of the interface', async () => {
    const host = await mountCard('de-DE');
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    masteryButton(host).click();
    await flushPromises();

    expect(useVocabularyStore().isMastered(42)).toBe(true);
    expect(host.querySelector('.word-card__alert')?.textContent?.trim()).toBe(
      'Der Browserspeicher ist nicht verfügbar, daher konnte diese Änderung nicht in diesem Browser gespeichert werden.',
    );
  });
});
