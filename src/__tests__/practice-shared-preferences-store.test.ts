import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { WordSessionMode } from 'src/models/practice';
import type { PracticePreferences } from 'src/models/practice-preferences';
import { SHORTCUT_ACTIONS, effectiveCombo } from 'src/services/practice/shared/shortcut-registry';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

const STORAGE_KEY = 'happyenglish-practice-preferences';

/** API.md §1, "Defaults and valid ranges". */
const DEFAULTS: PracticePreferences = {
  answer: {
    wrongLoop: true,
    requireCorrection: true,
    keepAnswerVisible: true,
    autoSubmit: true,
    shuffle: false,
    continuous: false,
    continuousGapSeconds: 5,
    playRate: 1,
    playCount: 1,
  },
  sound: {
    keySound: false,
    resultSound: true,
    completeSound: true,
    volume: 0.5,
    autoPlayOnLookup: true,
  },
  display: {
    studyMode: false,
    showExample: true,
    showPhonetic: false,
    showMeaning: true,
    showSyllables: true,
    fontScale: 1,
  },
  review: { dailyLimit: 100, addFavoritesToReview: true },
  walkman: { gapSeconds: 2, loop: false, showMeaning: false },
  listening: { playRate: 1, slowRate: 0.7, autoPlay: true, showSource: false },
  lastWordMode: 'dictation',
  shortcuts: {},
};

const stored = (): unknown => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');

/** A store created by a fresh Pinia, as after a page reload. */
function reloadStore() {
  setActivePinia(createPinia());
  return usePracticePreferencesStore();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('practice preferences store', () => {
  it('starts with the defaults of the contract and writes nothing by itself', () => {
    const store = usePracticePreferencesStore();

    expect(store.preferences).toEqual(DEFAULTS);
    expect(store.preferences.answer.playRate).toBe(1);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('gives every store instance its own default objects', () => {
    usePracticePreferencesStore().update('answer', { shuffle: true });
    localStorage.clear();

    expect(reloadStore().preferences).toEqual(DEFAULTS);
  });

  it('persists updates across a new Pinia', () => {
    const store = usePracticePreferencesStore();

    store.update('answer', { playRate: 1.25, autoSubmit: false });
    store.update('sound', { volume: 0.8 });
    store.update('display', { fontScale: 1.3, showPhonetic: true });
    store.update('review', { dailyLimit: 60 });
    store.update('walkman', { gapSeconds: 4, loop: true });
    store.update('listening', { slowRate: 0.6 });
    store.setLastWordMode('smart');
    store.setShortcut('word.replay', 'Ctrl+R');

    const expected: PracticePreferences = {
      ...DEFAULTS,
      answer: { ...DEFAULTS.answer, playRate: 1.25, autoSubmit: false },
      sound: { ...DEFAULTS.sound, volume: 0.8 },
      display: { ...DEFAULTS.display, fontScale: 1.3, showPhonetic: true },
      review: { ...DEFAULTS.review, dailyLimit: 60 },
      walkman: { ...DEFAULTS.walkman, gapSeconds: 4, loop: true },
      listening: { ...DEFAULTS.listening, slowRate: 0.6 },
      lastWordMode: 'smart',
      shortcuts: { 'word.replay': 'Ctrl+R' },
    };
    expect(store.preferences).toEqual(expected);
    expect(stored()).toEqual(expected);
    expect(reloadStore().preferences).toEqual(expected);
  });

  it('takes over what another tab saved, so its next write keeps that change', () => {
    const store = usePracticePreferencesStore();
    store.update('sound', { volume: 0.8 });
    const fromOtherTab = { ...DEFAULTS, review: { ...DEFAULTS.review, dailyLimit: 60 } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fromOtherTab));
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));

    expect(store.preferences.review.dailyLimit).toBe(60);
    expect(store.preferences.sound.volume).toBe(DEFAULTS.sound.volume);

    window.dispatchEvent(new StorageEvent('storage', { key: 'another-key' }));
    store.update('walkman', { loop: true });
    expect(stored()).toEqual({
      ...fromOtherTab,
      walkman: { ...DEFAULTS.walkman, loop: true },
    });
  });

  it('falls back field by field when stored values are invalid', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        answer: {
          playRate: 9,
          playCount: 2.5,
          autoSubmit: 'yes',
          shuffle: true,
          continuousGapSeconds: 10,
          wrongLoop: null,
        },
        sound: 'loud',
        display: { fontScale: 1.2, showPhonetic: true, showSyllables: 0 },
        review: { dailyLimit: 5, addFavoritesToReview: false },
        walkman: { gapSeconds: 3, loop: 'true' },
        listening: { slowRate: 0.95, playRate: 1.25 },
        lastWordMode: 'karaoke',
        shortcuts: ['word.replay'],
        unknownSection: { a: 1 },
      }),
    );

    const { preferences } = usePracticePreferencesStore();

    expect(preferences.answer).toEqual({
      ...DEFAULTS.answer,
      shuffle: true,
      continuousGapSeconds: 10,
    });
    expect(preferences.sound).toEqual(DEFAULTS.sound);
    expect(preferences.display).toEqual({ ...DEFAULTS.display, showPhonetic: true });
    expect(preferences.review).toEqual({ dailyLimit: 100, addFavoritesToReview: false });
    expect(preferences.walkman).toEqual({ ...DEFAULTS.walkman, gapSeconds: 3 });
    expect(preferences.listening).toEqual({ ...DEFAULTS.listening, playRate: 1.25 });
    expect(preferences.lastWordMode).toBe('dictation');
    expect(preferences.shortcuts).toEqual({});
    expect(preferences).not.toHaveProperty('unknownSection');
  });

  it('accepts the limits of every range and rejects the values just outside', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        answer: { continuousGapSeconds: 30, playRate: 0.5, playCount: 5 },
        sound: { volume: 0 },
        review: { dailyLimit: 500 },
        walkman: { gapSeconds: 10 },
        listening: { playRate: 1.5, slowRate: 0.9 },
        lastWordMode: 'walkman',
      }),
    );
    const accepted = usePracticePreferencesStore().preferences;
    expect(accepted.answer).toMatchObject({
      continuousGapSeconds: 30,
      playRate: 0.5,
      playCount: 5,
    });
    expect(accepted.sound.volume).toBe(0);
    expect(accepted.review.dailyLimit).toBe(500);
    expect(accepted.walkman.gapSeconds).toBe(10);
    expect(accepted.listening).toMatchObject({ playRate: 1.5, slowRate: 0.9 });
    expect(accepted.lastWordMode).toBe('walkman');

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        answer: { continuousGapSeconds: 2, playRate: 1.6, playCount: 0 },
        sound: { volume: 1.01 },
        review: { dailyLimit: 501 },
        walkman: { gapSeconds: 0 },
        listening: { playRate: 0.4, slowRate: 1 },
      }),
    );
    expect(reloadStore().preferences).toEqual(DEFAULTS);
  });

  it('keeps only usable shortcut overrides from storage', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        shortcuts: {
          'word.replay': 'Ctrl+R',
          'word.reveal': 'Ctrl+H',
          'walkman.pause': '',
          'word.submit': 'Ctrl+Enter',
          'word.choice1': 'A',
          'nope.action': 'X',
          'word.skip': 5,
          'word.previous': 'ArrowUp',
          'word.favorite': 'Ctrl+W',
          'word.toggleList': 'Shift',
        },
      }),
    );

    expect(usePracticePreferencesStore().preferences.shortcuts).toEqual({
      'word.replay': 'Ctrl+R',
      'word.reveal': 'Ctrl+H',
      'walkman.pause': '',
    });
  });

  it.each([['{broken'], ['null'], ['[]'], ['"text"'], ['42']])(
    'uses the defaults when storage holds %s',
    (raw) => {
      localStorage.setItem(STORAGE_KEY, raw);

      expect(usePracticePreferencesStore().preferences).toEqual(DEFAULTS);
    },
  );

  it('ignores invalid values in an update and keeps the rest of the patch', () => {
    const store = usePracticePreferencesStore();
    store.update('answer', { playRate: 0.75 });

    store.update('answer', { playRate: 3, playCount: 2, continuous: true });
    store.update('display', { fontScale: 2 });
    store.update('answer', { extra: true } as Partial<PracticePreferences['answer']>);

    expect(store.preferences.answer).toEqual({
      ...DEFAULTS.answer,
      playRate: 0.75,
      playCount: 2,
      continuous: true,
    });
    expect(store.preferences.display).toEqual(DEFAULTS.display);
    expect(store.preferences.sound).toEqual(DEFAULTS.sound);
  });

  it('remembers the last word mode and ignores an unknown one', () => {
    const store = usePracticePreferencesStore();

    store.setLastWordMode('walkman');
    expect(store.preferences.lastWordMode).toBe('walkman');

    store.setLastWordMode('karaoke' as WordSessionMode);
    expect(store.preferences.lastWordMode).toBe('walkman');
    expect(reloadStore().preferences.lastWordMode).toBe('walkman');
  });

  it('stores shortcut overrides only for re-bindable actions and usable combos', () => {
    const store = usePracticePreferencesStore();

    store.setShortcut('word.replay', 'Ctrl+R');
    store.setShortcut('word.reveal', 'Ctrl+H');
    store.setShortcut('walkman.pause', '');
    store.setShortcut('word.submit', 'Ctrl+Enter');
    store.setShortcut('nope.action', 'X');
    store.setShortcut('word.favorite', 'Ctrl+W');
    store.setShortcut('word.toggleList', 'Control');

    expect(store.preferences.shortcuts).toEqual({
      'word.replay': 'Ctrl+R',
      'word.reveal': 'Ctrl+H',
      'walkman.pause': '',
    });
    const combos = Object.fromEntries(
      SHORTCUT_ACTIONS.map((action) => [
        action.id,
        effectiveCombo(action, store.preferences.shortcuts),
      ]),
    );
    expect(combos).toMatchObject({
      'word.replay': 'Ctrl+R',
      'word.reveal': 'Ctrl+H',
      'walkman.pause': '',
      'word.submit': 'Enter',
      'word.favorite': 'Ctrl+Q',
      'word.toggleList': 'Ctrl+L',
    });
  });

  it('returns an action to its default with null or with the default combo', () => {
    const store = usePracticePreferencesStore();
    store.setShortcut('word.replay', 'Ctrl+R');
    store.setShortcut('word.skip', 'Ctrl+J');

    store.setShortcut('word.replay', null);
    expect(store.preferences.shortcuts).toEqual({ 'word.skip': 'Ctrl+J' });

    store.setShortcut('word.skip', 'ArrowDown');
    expect(store.preferences.shortcuts).toEqual({});
    expect(stored()).toMatchObject({ shortcuts: {} });
  });

  it('keeps the current override when the new combo is reserved', () => {
    const store = usePracticePreferencesStore();
    store.setShortcut('word.replay', 'Ctrl+R');

    store.setShortcut('word.replay', 'F5');

    expect(store.preferences.shortcuts).toEqual({ 'word.replay': 'Ctrl+R' });
  });

  it('resets all shortcuts and nothing else', () => {
    const store = usePracticePreferencesStore();
    store.update('sound', { volume: 0.2 });
    store.setShortcut('word.replay', 'Ctrl+R');
    store.setShortcut('sentence.replay', 'Ctrl+R');

    store.resetShortcuts();

    expect(store.preferences.shortcuts).toEqual({});
    expect(store.preferences.sound.volume).toBe(0.2);
    expect(reloadStore().preferences).toEqual({
      ...DEFAULTS,
      sound: { ...DEFAULTS.sound, volume: 0.2 },
    });
  });

  it('also persists a field that is assigned directly', () => {
    const store = usePracticePreferencesStore();

    store.preferences.display.showSyllables = false;

    expect(stored()).toMatchObject({ display: { showSyllables: false } });
    expect(reloadStore().preferences.display.showSyllables).toBe(false);
  });

  it('keeps working in memory when storage refuses to save', () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });
    const store = usePracticePreferencesStore();

    expect(() => {
      store.update('answer', { playCount: 3 });
    }).not.toThrow();

    expect(store.preferences.answer.playCount).toBe(3);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
