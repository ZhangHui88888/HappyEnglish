/**
 * Helpers of the settings tabs: typed single-field writes into one preference section, and the
 * on/off rows built from a section's boolean fields (label and hint from the `settings` i18n
 * module: `practice.settings.<section>.<field>` and `…<field>Hint`).
 */
import { useI18n } from 'vue-i18n';
import type {
  PracticePreferenceSection,
  PracticePreferences,
} from 'src/models/practice-preferences';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useFieldFilter, type PracticeSettingsField } from './settings-scope';

/** One on/off preference of a settings list. */
export interface SettingsToggleItem {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  set: (value: boolean) => void;
}

type SectionValues<K extends PracticePreferenceSection> = PracticePreferences[K];

/** Fields of a preference section that hold a boolean. */
export type FlagField<K extends PracticePreferenceSection> = {
  [F in keyof SectionValues<K>]: SectionValues<K>[F] extends boolean ? F : never;
}[keyof SectionValues<K>] &
  string;

export type SectionWriter<K extends PracticePreferenceSection> = <F extends keyof SectionValues<K>>(
  field: F,
  value: SectionValues<K>[F],
) => void;

/** Writes one field of `section`; the store keeps the current value when `value` is invalid. */
export function useSectionWriter<K extends PracticePreferenceSection>(
  section: K,
): SectionWriter<K> {
  const store = usePracticePreferencesStore();
  return (field, value) => {
    const patch: Partial<SectionValues<K>> = {};
    patch[field] = value;
    store.update(section, patch);
  };
}

/** Builds the toggle row of a boolean field of `section`, reading the store when called. */
export function useFlagItems<K extends PracticePreferenceSection>(
  section: K,
): (field: FlagField<K>, disabled?: boolean) => SettingsToggleItem {
  const { t } = useI18n();
  const store = usePracticePreferencesStore();
  const write = useSectionWriter(section);
  return (field, disabled = false) => ({
    id: field,
    label: t(`practice.settings.${section}.${field}`),
    hint: t(`practice.settings.${section}.${field}Hint`),
    checked: store.preferences[section][field] === true,
    disabled,
    set: (value) => write(field, value as SectionValues<K>[FlagField<K>]),
  });
}

/**
 * The toggle rows of those `fields` that the dialog shows to the calling practice
 * (`settings-scope.ts`); `disabled` says which of them are greyed out.
 */
export function useShownFlags<K extends 'answer' | 'sound' | 'display'>(
  section: K,
): (
  fields: readonly FlagField<K>[],
  disabled?: (field: FlagField<K>) => boolean,
) => SettingsToggleItem[] {
  const flag = useFlagItems(section);
  const shows = useFieldFilter();
  return (fields, disabled = () => false) =>
    fields
      .filter((field) => shows(`${section}.${field}` as PracticeSettingsField))
      .map((field) => flag(field, disabled(field)));
}
