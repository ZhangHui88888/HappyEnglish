/**
 * What the Shortcuts tab shows: every scope of the registry with its actions, their labels and
 * current combos, and the inline message of a row (a refused combo, or a typing key bound to
 * an action of a scope that has an answer input).
 */
import { computed, type ComputedRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { isTypingCombo } from 'src/services/practice/sessions/shortcut-matching';
import {
  actionsOfScope,
  effectiveCombo,
  shortcutLabelKey,
  type ShortcutAction,
  type ShortcutScope,
} from 'src/services/practice/shared/shortcut-registry';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useComboFormatter } from './shortcut-labels';
import type { ShortcutEditor, ShortcutProblem } from './useShortcutEditor';

export interface ShortcutRowView {
  id: string;
  label: string;
  /** Formatted current combo ("None" when the action has no shortcut). */
  keys: string;
  fixed: boolean;
  /** Has a combo that "remove" can take away. */
  removable: boolean;
  /** Bound to something else than its default. */
  overridden: boolean;
  capturing: boolean;
  message: string;
  tone: 'error' | 'warning';
}

export interface ShortcutGroupView {
  scope: ShortcutScope;
  title: string;
  rows: ShortcutRowView[];
}

const SCOPES: readonly ShortcutScope[] = [
  'word',
  'walkman',
  'marking',
  'sentence',
  'playback',
  'typing',
];
/** Scopes whose sessions type into an answer input, where typing keys never fire a shortcut. */
const ANSWER_INPUT_SCOPES = new Set<ShortcutScope>(['word', 'sentence']);

const typesText = (action: ShortcutAction, combo: string): boolean =>
  !action.fixed && ANSWER_INPUT_SCOPES.has(action.scope) && combo !== '' && isTypingCombo(combo);

export function useShortcutRows(
  editor: Pick<ShortcutEditor, 'capturing' | 'problem'>,
): ComputedRef<ShortcutGroupView[]> {
  const { t } = useI18n();
  const store = usePracticePreferencesStore();
  const format = useComboFormatter();

  const problemText = (problem: ShortcutProblem): string => {
    const keys = format(problem.combo);
    return problem.kind === 'reserved'
      ? t('practice.settings.shortcutEditor.reserved', { keys })
      : t('practice.settings.shortcutEditor.duplicate', {
          keys,
          action: t(shortcutLabelKey(problem.otherId)),
        });
  };

  const messageOf = (
    action: ShortcutAction,
    combo: string,
  ): Pick<ShortcutRowView, 'message' | 'tone'> => {
    const problem = editor.problem.value;
    if (problem?.actionId === action.id) return { message: problemText(problem), tone: 'error' };
    const message = typesText(action, combo) ? t('practice.settings.shortcutEditor.typingKey') : '';
    return { message, tone: 'warning' };
  };

  const rowOf = (action: ShortcutAction): ShortcutRowView => {
    const combo = effectiveCombo(action, store.preferences.shortcuts);
    return {
      id: action.id,
      label: t(shortcutLabelKey(action.id)),
      keys: format(combo),
      fixed: action.fixed,
      removable: !action.fixed && combo !== '',
      overridden: action.id in store.preferences.shortcuts,
      capturing: editor.capturing.value === action.id,
      ...messageOf(action, combo),
    };
  };

  return computed(() =>
    SCOPES.map((scope) => ({
      scope,
      title: t(`practice.settings.shortcutScopes.${scope}`),
      rows: actionsOfScope(scope).map(rowOf),
    })),
  );
}
