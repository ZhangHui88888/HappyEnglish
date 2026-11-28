/**
 * Key labels shown on the buttons of the listening session, following the learner's shortcut
 * overrides (SPEC 6.11).
 */
import { SHORTCUT_ACTIONS, effectiveCombo } from 'src/services/practice/shared/shortcut-registry';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

const KEY_SYMBOLS: Readonly<Record<string, string>> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

/** `'Ctrl+ArrowUp'` → `'Ctrl+↑'`, `'Digit1'` → `'1'`; `''` (no shortcut) stays `''`. */
export function comboLabel(combo: string): string {
  return combo
    .split('+')
    .map((part) => KEY_SYMBOLS[part] ?? part.replace(/^Digit(\d)$/, '$1'))
    .join('+');
}

/** The combo bound to a shortcut action (`'ArrowUp'`, `'Ctrl+K'`); `''` when it has none. */
export function useShortcutCombo(): (actionId: string) => string {
  const store = usePracticePreferencesStore();
  return (actionId) => {
    const action = SHORTCUT_ACTIONS.find((candidate) => candidate.id === actionId);
    return action ? effectiveCombo(action, store.preferences.shortcuts) : '';
  };
}

/** Label of the key bound to a shortcut action; `''` when the action has no key. */
export function useShortcutLabel(): (actionId: string) => string {
  const comboOf = useShortcutCombo();
  return (actionId) => comboLabel(comboOf(actionId));
}
