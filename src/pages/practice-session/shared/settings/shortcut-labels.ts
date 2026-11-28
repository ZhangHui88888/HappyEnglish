/**
 * Human-readable key combos for the practice shortcuts (registry format 'Ctrl+Shift+ArrowUp' →
 * 'Ctrl + Shift + ↑'). Modifier and special key names come from the `settings` i18n module;
 * arrows, digits and letters are shown as they are printed on the keys.
 */
import { useI18n } from 'vue-i18n';
import { SHORTCUT_ACTIONS, effectiveCombo } from 'src/services/practice/shared/shortcut-registry';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

const KEY_NAMES = new Map([
  ['Ctrl', 'ctrl'],
  ['Control', 'ctrl'],
  ['Alt', 'alt'],
  ['Shift', 'shift'],
  ['Meta', 'meta'],
  ['Space', 'space'],
  ['Enter', 'enter'],
  ['Escape', 'escape'],
  ['Tab', 'tab'],
  ['Backspace', 'backspace'],
  ['Delete', 'delete'],
]);
const SYMBOLS = new Map([
  ['ArrowUp', '↑'],
  ['ArrowDown', '↓'],
  ['ArrowLeft', '←'],
  ['ArrowRight', '→'],
  ['Plus', '+'],
]);
const DIGIT = /^Digit(\d)$/;

/** Formats a registry combo for display; `''` (no shortcut) becomes "None". */
export function useComboFormatter(): (combo: string) => string {
  const { t } = useI18n();
  const keyLabel = (part: string): string => {
    const name = KEY_NAMES.get(part);
    if (name) return t(`practice.settings.keys.${name}`);
    return SYMBOLS.get(part) ?? DIGIT.exec(part)?.[1] ?? part;
  };
  return (combo) =>
    combo === ''
      ? t('practice.settings.shortcutEditor.none')
      : combo.split('+').map(keyLabel).join(' + ');
}

/** "Label (keys)" with the action's current combo, or the label alone when it has none. */
export function useShortcutHint(): (actionId: string, label: string) => string {
  const { t } = useI18n();
  const store = usePracticePreferencesStore();
  const format = useComboFormatter();
  return (actionId, label) => {
    const action = SHORTCUT_ACTIONS.find((candidate) => candidate.id === actionId);
    const combo = action ? effectiveCombo(action, store.preferences.shortcuts) : '';
    return combo === ''
      ? label
      : t('practice.settings.shortcutHint', { action: label, keys: format(combo) });
  };
}
