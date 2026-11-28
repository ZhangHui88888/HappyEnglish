/**
 * Keyboard shortcuts of one practice scope (SPEC 6.11). Listens on the window in the capture
 * phase while the calling scope (component or effect scope) is alive, matches events against
 * the scope's actions with the user's overrides, and calls the handler of the matched action.
 */
import { onScopeDispose, type Ref } from 'vue';
import { comboFromEvent, type ShortcutScope } from 'src/services/practice/shared/shortcut-registry';
import {
  findShortcut,
  isActivatableControl,
  isIgnoredKeyEvent,
  isTextField,
  type ShortcutTarget,
} from 'src/services/practice/sessions/shortcut-matching';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

export interface PracticeShortcutOptions {
  /** `false` turns every shortcut of the scope off (for example while a panel is open). */
  enabled?: Ref<boolean>;
  /** The answer input: Enter, Tab, arrows and modifier combos keep working while it has focus. */
  answerInput?: Ref<HTMLElement | null>;
}

/**
 * `handlers` maps full action ids (`'word.replay'`) to what they do; actions without a
 * handler are left to the browser. Every handled key is `preventDefault`ed. A bare Alt fires
 * on keyup, and only when no other key was pressed after it went down and the window kept
 * the focus.
 */
export function usePracticeShortcuts(
  scope: ShortcutScope,
  handlers: Partial<Record<string, () => void>>,
  options: PracticeShortcutOptions = {},
): void {
  const store = usePracticePreferencesStore();
  /** The action a pressed bare Alt will trigger when it is released. */
  let pendingAlt: string | null = null;

  const enabled = (): boolean => options.enabled?.value !== false;

  function describeTarget(target: EventTarget | null): ShortcutTarget {
    const input = options.answerInput?.value ?? null;
    const inAnswerInput = input !== null && target instanceof Node && input.contains(target);
    return {
      inAnswerInput,
      inOtherTextField: !inAnswerInput && isTextField(target),
      onBody: target === document.body || target === document.documentElement,
      onControl: !inAnswerInput && isActivatableControl(target),
    };
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Alt') pendingAlt = null;
    if (!enabled() || isIgnoredKeyEvent(event) || (event.key === 'Tab' && event.shiftKey)) return;
    const combo = comboFromEvent(event);
    const action = findShortcut(
      scope,
      combo,
      store.preferences.shortcuts,
      describeTarget(event.target),
      (actionId) => handlers[actionId] !== undefined,
    );
    if (!action) return;
    event.preventDefault();
    if (combo === 'Alt') pendingAlt = action.id;
    else handlers[action.id]?.();
  }

  function onKeyup(event: KeyboardEvent): void {
    if (event.key !== 'Alt' || pendingAlt === null) return;
    const actionId = pendingAlt;
    pendingAlt = null;
    // Also when it no longer fires: the browser must not open its menu bar on this Alt.
    event.preventDefault();
    if (enabled()) handlers[actionId]?.();
  }

  function onBlur(): void {
    pendingAlt = null;
  }

  window.addEventListener('keydown', onKeydown, true);
  window.addEventListener('keyup', onKeyup, true);
  window.addEventListener('blur', onBlur);
  onScopeDispose(() => {
    window.removeEventListener('keydown', onKeydown, true);
    window.removeEventListener('keyup', onKeyup, true);
    window.removeEventListener('blur', onBlur);
  });
}
