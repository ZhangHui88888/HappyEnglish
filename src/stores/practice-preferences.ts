import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { PRACTICE_LIMITS, WORD_SESSION_MODES, type PracticeRange } from 'src/constants/practice';
import type { WordSessionMode } from 'src/models/practice';
import type {
  PracticePreferenceSection,
  PracticePreferences,
} from 'src/models/practice-preferences';
import { SHORTCUT_ACTIONS, isReservedCombo } from 'src/services/practice/shared/shortcut-registry';
import { readLocalJson, writeLocalJson } from 'src/utils/local-preferences';

const STORAGE_KEY = 'happyenglish-practice-preferences';

type FieldValidator = (value: unknown) => boolean;
type FieldValidators<T> = { [F in keyof T]: FieldValidator };
type SectionValidators = {
  [K in PracticePreferenceSection]: FieldValidators<PracticePreferences[K]>;
};

const isBoolean: FieldValidator = (value) => typeof value === 'boolean';
function within({ min, max }: PracticeRange): FieldValidator {
  return (value) => typeof value === 'number' && value >= min && value <= max;
}
function wholeWithin(range: PracticeRange): FieldValidator {
  return (value) => Number.isInteger(value) && within(range)(value);
}
const isFontScale: FieldValidator = (value) =>
  PRACTICE_LIMITS.fontScales.some((scale) => scale === value);
const isWordSessionMode = (value: unknown): value is WordSessionMode =>
  WORD_SESSION_MODES.some((mode) => mode === value);

/** One validator per stored field; a value that fails keeps the field's fallback. */
const VALIDATORS: SectionValidators = {
  answer: {
    wrongLoop: isBoolean,
    requireCorrection: isBoolean,
    keepAnswerVisible: isBoolean,
    autoSubmit: isBoolean,
    shuffle: isBoolean,
    continuous: isBoolean,
    continuousGapSeconds: within(PRACTICE_LIMITS.continuousGapSeconds),
    playRate: within(PRACTICE_LIMITS.playRate),
    playCount: wholeWithin(PRACTICE_LIMITS.playCount),
  },
  sound: {
    keySound: isBoolean,
    resultSound: isBoolean,
    completeSound: isBoolean,
    volume: within(PRACTICE_LIMITS.volume),
    autoPlayOnLookup: isBoolean,
  },
  display: {
    studyMode: isBoolean,
    showExample: isBoolean,
    showPhonetic: isBoolean,
    showMeaning: isBoolean,
    showSyllables: isBoolean,
    fontScale: isFontScale,
  },
  review: {
    dailyLimit: wholeWithin(PRACTICE_LIMITS.reviewDailyLimit),
    addFavoritesToReview: isBoolean,
  },
  walkman: {
    gapSeconds: within(PRACTICE_LIMITS.walkmanGapSeconds),
    loop: isBoolean,
    showMeaning: isBoolean,
  },
  listening: {
    playRate: within(PRACTICE_LIMITS.playRate),
    slowRate: within(PRACTICE_LIMITS.slowRate),
    autoPlay: isBoolean,
    showSource: isBoolean,
  },
};

const createDefaults = (): PracticePreferences => ({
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
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `fallback` with every field of `candidate` that passes its validator. */
function sanitizeFields<T extends object>(
  validators: FieldValidators<T>,
  candidate: unknown,
  fallback: T,
): T {
  const source = isRecord(candidate) ? candidate : {};
  const result = { ...fallback };
  for (const field of Object.keys(validators) as Array<keyof T & string>) {
    const value = source[field];
    if (validators[field](value)) result[field] = value as T[keyof T & string];
  }
  return result;
}

const REBINDABLE_ACTIONS = new Map(
  SHORTCUT_ACTIONS.filter((action) => !action.fixed).map((action) => [action.id, action]),
);

/** Overrides of known, re-bindable actions whose combo differs from the default and is usable. */
function sanitizeShortcuts(candidate: unknown): Record<string, string> {
  const shortcuts: Record<string, string> = {};
  for (const [actionId, combo] of Object.entries(isRecord(candidate) ? candidate : {})) {
    const action = REBINDABLE_ACTIONS.get(actionId);
    const usable = typeof combo === 'string' && !isReservedCombo(combo);
    if (action && usable && combo !== action.defaultCombo) shortcuts[actionId] = combo;
  }
  return shortcuts;
}

function loadPreferences(): PracticePreferences {
  const stored = readLocalJson(STORAGE_KEY);
  const saved = isRecord(stored) ? stored : {};
  const defaults = createDefaults();
  return {
    answer: sanitizeFields(VALIDATORS.answer, saved.answer, defaults.answer),
    sound: sanitizeFields(VALIDATORS.sound, saved.sound, defaults.sound),
    display: sanitizeFields(VALIDATORS.display, saved.display, defaults.display),
    review: sanitizeFields(VALIDATORS.review, saved.review, defaults.review),
    walkman: sanitizeFields(VALIDATORS.walkman, saved.walkman, defaults.walkman),
    listening: sanitizeFields(VALIDATORS.listening, saved.listening, defaults.listening),
    lastWordMode: isWordSessionMode(saved.lastWordMode)
      ? saved.lastWordMode
      : defaults.lastWordMode,
    shortcuts: sanitizeShortcuts(saved.shortcuts),
  };
}

/**
 * Per-browser preferences of the practice suite (localStorage). Read
 * `store.preferences.<section>.<field>`; write through the actions, which ignore invalid values.
 */
export const usePracticePreferencesStore = defineStore('practice-preferences', () => {
  const preferences = ref<PracticePreferences>(loadPreferences());

  watch(
    preferences,
    (value) => {
      // A failed write (blocked or full storage) keeps the preferences in memory only.
      writeLocalJson(STORAGE_KEY, value);
    },
    { deep: true, flush: 'sync' },
  );

  // Another tab saved the preferences: take its copy, so that this tab's next change (the whole
  // object is written) does not bring back the values the other tab has just replaced.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) preferences.value = loadPreferences();
  });

  /** Merges `patch` into a section; a field with an invalid value keeps its current value. */
  function update<K extends PracticePreferenceSection>(
    section: K,
    patch: Partial<PracticePreferences[K]>,
  ): void {
    const current = preferences.value[section];
    const next = sanitizeFields(VALIDATORS[section], { ...current, ...patch }, current);
    preferences.value = { ...preferences.value, [section]: next };
  }

  function setLastWordMode(mode: WordSessionMode): void {
    if (isWordSessionMode(mode)) preferences.value = { ...preferences.value, lastWordMode: mode };
  }

  /**
   * Binds `combo` to a re-bindable action; `null` (or the action's default combo) removes the
   * override, `''` leaves the action without a shortcut. Unknown or fixed actions and reserved
   * combos are ignored.
   */
  function setShortcut(actionId: string, combo: string | null): void {
    const action = REBINDABLE_ACTIONS.get(actionId);
    if (!action || (combo !== null && isReservedCombo(combo))) return;
    const { [actionId]: _replaced, ...shortcuts } = preferences.value.shortcuts;
    if (combo !== null && combo !== action.defaultCombo) shortcuts[actionId] = combo;
    preferences.value = { ...preferences.value, shortcuts };
  }

  function resetShortcuts(): void {
    preferences.value = { ...preferences.value, shortcuts: {} };
  }

  return { preferences, update, setLastWordMode, setShortcut, resetShortcuts };
});
