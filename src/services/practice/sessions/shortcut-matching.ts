/**
 * Pure rules of SPEC 6.11 that decide whether a key event may trigger a practice shortcut.
 * `usePracticeShortcuts` wires them to the window.
 */
import {
  actionsOfScope,
  effectiveCombo,
  type ShortcutAction,
  type ShortcutScope,
} from 'src/services/practice/shared/shortcut-registry';

/** Widgets that own their keys: shortcuts never fire for events inside them. */
const KEY_OWNING_CONTAINERS =
  '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]';
const EDITABLE =
  '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);
/**
 * Combos that type or edit text: one printable key or a caret / deletion key, optionally with
 * Shift (registry combo format: 'A', 'Shift+A', 'Digit1', 'Space', 'Plus', 'Backspace').
 */
const TYPING_COMBO =
  /^(?:Shift\+)?(?:Digit\d|Space|Plus|Backspace|Delete|ArrowLeft|ArrowRight|Home|End|.)$/u;
/** Controls that Enter or Space activates by itself: buttons, links, check boxes, tabs, … */
const ACTIVATABLE_CONTROLS = [
  'button',
  'a[href]',
  'summary',
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="file"]',
  'input[type="image"]',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="radio"]',
  '[role="tab"]',
].join(', ');
/** Keys a focused control answers itself; a shortcut on them leaves the control alone. */
const ACTIVATION_COMBOS = new Set(['Enter', 'Space']);

/** Text inputs, text areas, selects and editable content: typing there must keep working. */
export function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.closest(EDITABLE)) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && !NON_TEXT_INPUT_TYPES.has(target.type);
}

export function isTypingCombo(combo: string): boolean {
  return TYPING_COMBO.test(combo);
}

/** A control that Enter or Space activates by itself (a button, a link, a check box, …). */
export function isActivatableControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(ACTIVATABLE_CONTROLS) !== null;
}

/**
 * Events no shortcut may react to: IME composition, auto-repeat, events another handler
 * already took, and keys pressed inside a dialog, list box or menu.
 */
export function isIgnoredKeyEvent(event: KeyboardEvent): boolean {
  if (event.isComposing || event.key === 'Process' || event.repeat || event.defaultPrevented) {
    return true;
  }
  return event.target instanceof Element && event.target.closest(KEY_OWNING_CONTAINERS) !== null;
}

export interface ShortcutTarget {
  /** The event target is the session's answer input (or inside it). */
  inAnswerInput: boolean;
  /** The event target is a text field other than the answer input. */
  inOtherTextField: boolean;
  /** Nothing is focused (the target is the body or the document element). */
  onBody: boolean;
  /** The target is a control that Enter or Space activates itself (`isActivatableControl`). */
  onControl?: boolean;
}

/**
 * The action of `scope` bound to `combo` that has a handler and may fire for `target`.
 * Nothing fires in other text fields. In the answer input, typing combos never fire and
 * neither do actions with `allowInTextInput: false`; everything else does (Enter, Tab,
 * arrows, Alt and Ctrl / Alt / Meta combos are meant to work while typing). Tab fires only
 * from the answer input or the body. Enter and Space on a focused button, link or similar
 * control stay with that control (its own click), whatever action they are bound to.
 */
export function findShortcut(
  scope: ShortcutScope,
  combo: string,
  overrides: Record<string, string>,
  target: ShortcutTarget,
  hasHandler: (actionId: string) => boolean,
): ShortcutAction | undefined {
  if (target.inOtherTextField) return undefined;
  if (target.onControl === true && ACTIVATION_COMBOS.has(combo)) return undefined;
  if (combo === 'Tab' && !target.inAnswerInput && !target.onBody) return undefined;
  if (target.inAnswerInput && isTypingCombo(combo)) return undefined;
  return actionsOfScope(scope).find(
    (action) =>
      effectiveCombo(action, overrides) === combo &&
      hasHandler(action.id) &&
      (action.allowInTextInput || !target.inAnswerInput),
  );
}
