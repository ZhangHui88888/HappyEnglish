/**
 * Every keyboard action of the practice suite (SPEC 6.11) and the helpers that turn key events
 * into combo strings. Combo format: modifiers in the order Ctrl, Alt, Shift, Meta, then the key,
 * joined with '+' ('Ctrl+Shift+T'). Keys: digits are 'Digit0'…'Digit9' (top row and numpad,
 * taken from `event.code`), letters are upper-case, the space bar is 'Space', '+' is 'Plus',
 * everything else is `event.key` ('Tab', 'Enter', 'ArrowUp', 'Escape', 'F5'). A modifier pressed
 * on its own is its `event.key`: 'Alt', 'Control', 'Shift', 'Meta'. '' means "no shortcut".
 */

export type ShortcutScope = 'word' | 'walkman' | 'marking' | 'sentence' | 'playback' | 'typing';

export interface ShortcutAction {
  /** '<scope>.<name>', for example 'word.replay'. */
  id: string;
  scope: ShortcutScope;
  /** '' = none. */
  defaultCombo: string;
  /** A fixed action cannot be re-bound. */
  fixed: boolean;
  /** False for actions bound to a printable key, which must stay typable in text inputs. */
  allowInTextInput: boolean;
}

type ActionId = `${ShortcutScope}.${string}`;
type ActionFlags = Partial<Pick<ShortcutAction, 'fixed' | 'allowInTextInput'>>;

const define = (id: ActionId, defaultCombo: string, flags: ActionFlags = {}): ShortcutAction => ({
  id,
  scope: id.slice(0, id.indexOf('.')) as ShortcutScope,
  defaultCombo,
  fixed: flags.fixed ?? false,
  allowInTextInput: flags.allowInTextInput ?? true,
});

/** A fixed action on a digit key: it never fires while the focus is in a text input. */
const defineDigit = (id: ActionId, digit: number): ShortcutAction =>
  define(id, `Digit${digit}`, { fixed: true, allowInTextInput: false });

export const SHORTCUT_ACTIONS: readonly ShortcutAction[] = [
  define('word.replay', 'Tab'),
  define('word.playExample', 'Alt'),
  define('word.previous', 'ArrowUp'),
  define('word.skip', 'ArrowDown'),
  define('word.submit', 'Enter', { fixed: true }),
  define('word.markKnown', 'Ctrl+ArrowRight'),
  define('word.favorite', 'Ctrl+Q'),
  define('word.toggleList', 'Ctrl+L'),
  define('word.toggleExample', 'Ctrl+I'),
  define('word.togglePhonetic', 'Ctrl+Y'),
  define('word.reveal', ''),
  defineDigit('word.choice1', 1),
  defineDigit('word.choice2', 2),
  defineDigit('word.choice3', 3),
  defineDigit('word.choice4', 4),
  defineDigit('word.dontKnow', 5),

  define('walkman.previous', 'ArrowUp'),
  define('walkman.next', 'ArrowDown'),
  define('walkman.pause', 'Alt'),
  define('walkman.favorite', 'ArrowLeft'),

  define('marking.replay', 'Tab'),
  define('marking.slow', 'Alt'),
  defineDigit('marking.rate1', 1),
  defineDigit('marking.rate2', 2),
  defineDigit('marking.rate3', 3),
  define('marking.next', 'Enter', { fixed: true }),

  define('sentence.previous', 'ArrowUp'),
  define('sentence.submitNext', 'ArrowDown'),
  define('sentence.replay', 'Tab'),
  define('sentence.pause', 'Alt'),

  define('playback.pause', 'Alt'),
  define('playback.previous', 'ArrowUp'),
  define('playback.next', 'ArrowDown'),

  define('typing.pause', 'Escape', { fixed: true }),
];

export function actionsOfScope(scope: ShortcutScope): ShortcutAction[] {
  return SHORTCUT_ACTIONS.filter((action) => action.scope === scope);
}

/** The combo an action answers to: its default unless it can be re-bound and has an override. */
export function effectiveCombo(action: ShortcutAction, overrides: Record<string, string>): string {
  if (action.fixed) return action.defaultCombo;
  return overrides[action.id] ?? action.defaultCombo;
}

type ModifierFlag = 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey';

/** Combo name and event flag of each modifier, in combo order, keyed by its `event.key`. */
const MODIFIERS = new Map<string, { name: string; flag: ModifierFlag }>([
  ['Control', { name: 'Ctrl', flag: 'ctrlKey' }],
  ['Alt', { name: 'Alt', flag: 'altKey' }],
  ['Shift', { name: 'Shift', flag: 'shiftKey' }],
  ['Meta', { name: 'Meta', flag: 'metaKey' }],
]);
const NAMED_KEYS = new Map([
  [' ', 'Space'],
  ['+', 'Plus'],
]);

function keyName(event: KeyboardEvent): string {
  // Browser autofill and some input methods dispatch keydown events without `key` or `code`.
  const { code, key } = event as Partial<Pick<KeyboardEvent, 'code' | 'key'>>;
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code ?? '')?.[1];
  if (digit !== undefined) return `Digit${digit}`;
  if (!key) return 'Unidentified';
  return NAMED_KEYS.get(key) ?? (key.length === 1 ? key.toUpperCase() : key);
}

/** The combo string of a key event, in the format described at the top of this file. */
export function comboFromEvent(event: KeyboardEvent): string {
  const key = keyName(event);
  const pressed = [...MODIFIERS]
    .filter(([modifierKey, modifier]) => modifierKey !== key && event[modifier.flag])
    .map(([, modifier]) => modifier.name);
  return [...pressed, key].join('+');
}

/** Combos the browser or the operating system keeps for itself. */
const RESERVED_COMBOS = new Set([
  'Ctrl+W',
  'Ctrl+T',
  'Ctrl+N',
  'Ctrl+Shift+W',
  'Ctrl+Shift+T',
  'Ctrl+Shift+N',
  'Ctrl+Tab',
  'Ctrl+Shift+Tab',
  'Ctrl+PageUp',
  'Ctrl+PageDown',
  'Alt+F4',
  'Ctrl+E',
  'F5',
  'F11',
  'F12',
]);
/** Keys that cannot be the key of a shortcut (a lone 'Alt' is the one usable modifier). */
const UNUSABLE_KEYS = new Set([...MODIFIERS.keys(), 'AltGraph', 'Process', 'Dead', 'Unidentified']);

/**
 * True for a combo that must not be assigned to an action: reserved by the browser or the
 * system, made of modifier keys only (except a lone 'Alt'), or not a real key at all.
 */
export function isReservedCombo(combo: string): boolean {
  if (combo === 'Alt') return false;
  const key = combo.slice(combo.lastIndexOf('+') + 1);
  return RESERVED_COMBOS.has(combo) || UNUSABLE_KEYS.has(key);
}

/** i18n key of an action's label: 'word.replay' → 'practice.settings.shortcuts.wordReplay'. */
export function shortcutLabelKey(actionId: string): string {
  const name = actionId.replace(/\.(.)/g, (_match, letter: string) => letter.toUpperCase());
  return `practice.settings.shortcuts.${name}`;
}
