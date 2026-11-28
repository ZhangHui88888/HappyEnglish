/**
 * State of the shortcut editor (SPEC 6.11): which action is waiting for a key press, what was
 * wrong with the last combo, and the commands of the Shortcuts tab. While capturing, the next
 * key press (or a lone modifier released on its own, such as Alt) becomes the action's combo;
 * Escape cancels through the shared overlay close stack, so it never closes the dialog.
 */
import { computed, onScopeDispose, ref, type Ref } from 'vue';
import { useOverlayCloseStack } from 'src/composables/useOverlayCloseStack';
import {
  SHORTCUT_ACTIONS,
  actionsOfScope,
  comboFromEvent,
  effectiveCombo,
  isReservedCombo,
  type ShortcutAction,
} from 'src/services/practice/shared/shortcut-registry';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

export type ShortcutProblem =
  | { kind: 'reserved'; actionId: string; combo: string }
  | { kind: 'duplicate'; actionId: string; combo: string; otherId: string };

export interface ShortcutEditor {
  /** Id of the action waiting for its new combo. */
  capturing: Ref<string | null>;
  /** Why the last combo was refused; cleared by the next successful change. */
  problem: Ref<ShortcutProblem | null>;
  /** Starts capturing for an action, or cancels when it is already capturing. */
  toggleCapture: (actionId: string) => void;
  /** Leaves the action without a shortcut. */
  clear: (actionId: string) => void;
  /** Gives the action its default combo back. */
  reset: (actionId: string) => void;
  resetAll: () => void;
}

/** Keys that only modify another key: pressed alone they wait for the next key or their release. */
const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'AltGraph']);

const editableAction = (actionId: string | null): ShortcutAction | undefined =>
  SHORTCUT_ACTIONS.find((action) => action.id === actionId && !action.fixed);

export function useShortcutEditor(): ShortcutEditor {
  const store = usePracticePreferencesStore();
  const capturing = ref<string | null>(null);
  const problem = ref<ShortcutProblem | null>(null);
  /** A modifier pressed while capturing and not followed by another key yet. */
  let heldModifier: string | null = null;
  /** The key that ended a capture: its keyup must not reach the page (Space would click). */
  let swallowedKey: string | null = null;

  const otherActionWith = (action: ShortcutAction, combo: string): ShortcutAction | undefined =>
    actionsOfScope(action.scope).find(
      (other) =>
        other.id !== action.id && effectiveCombo(other, store.preferences.shortcuts) === combo,
    );

  /** Binds `combo` (`null` = the default) unless it is reserved or taken inside the scope. */
  function bind(action: ShortcutAction, combo: string | null): boolean {
    const target = combo ?? action.defaultCombo;
    if (target !== '' && isReservedCombo(target)) {
      problem.value = { kind: 'reserved', actionId: action.id, combo: target };
      return false;
    }
    const other = target === '' ? undefined : otherActionWith(action, target);
    if (other) {
      problem.value = { kind: 'duplicate', actionId: action.id, combo: target, otherId: other.id };
      return false;
    }
    store.setShortcut(action.id, combo);
    problem.value = null;
    return true;
  }

  function cancelCapture(): void {
    capturing.value = null;
    heldModifier = null;
    problem.value = null;
  }

  function commit(combo: string): void {
    const action = editableAction(capturing.value);
    if (action && bind(action, combo)) {
      capturing.value = null;
      heldModifier = null;
    }
  }

  function swallow(event: KeyboardEvent): void {
    event.preventDefault();
    event.stopPropagation();
  }

  function onKeydown(event: KeyboardEvent): void {
    // Escape belongs to the overlay close stack, which cancels the capture.
    if (capturing.value === null || event.key === 'Escape') return;
    swallow(event);
    if (event.repeat) return;
    if (MODIFIER_KEYS.has(event.key)) {
      heldModifier = event.key;
      return;
    }
    heldModifier = null;
    swallowedKey = event.key;
    commit(comboFromEvent(event));
  }

  function onKeyup(event: KeyboardEvent): void {
    if (swallowedKey !== null && event.key === swallowedKey) {
      swallowedKey = null;
      swallow(event);
      return;
    }
    if (capturing.value === null || event.key !== heldModifier) return;
    swallow(event);
    heldModifier = null;
    commit(comboFromEvent(event));
  }

  function onBlur(): void {
    heldModifier = null;
  }

  const editAction = (actionId: string, combo: string | null): void => {
    cancelCapture();
    const action = editableAction(actionId);
    if (action) bind(action, combo);
  };

  useOverlayCloseStack({
    isOpen: computed(() => capturing.value !== null),
    onClose: cancelCapture,
  });
  // Window, capture phase; the session's own shortcuts ignore keys inside the dialog, and
  // handled keys are `preventDefault`ed for them as well. One abort removes all three.
  const listeners = new AbortController();
  const { signal } = listeners;
  window.addEventListener('keydown', onKeydown, { capture: true, signal });
  window.addEventListener('keyup', onKeyup, { capture: true, signal });
  window.addEventListener('blur', onBlur, { signal });
  onScopeDispose(() => listeners.abort());

  return {
    capturing,
    problem,
    toggleCapture: (actionId) => {
      const again = capturing.value === actionId;
      cancelCapture();
      if (!again && editableAction(actionId)) capturing.value = actionId;
    },
    clear: (actionId) => editAction(actionId, ''),
    reset: (actionId) => editAction(actionId, null),
    resetAll: () => {
      cancelCapture();
      store.resetShortcuts();
    },
  };
}
