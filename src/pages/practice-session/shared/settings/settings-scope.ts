/**
 * Which settings a practice offers in the practice settings dialog (its prop `fields`): single
 * fields of the answering, sound and display tabs as `<tab>.<field>`, or a whole tab
 * (`'review'`, `'shortcuts'`). A tab without any listed setting is left out; without a list
 * the dialog shows everything (word sessions).
 */
import { inject, provide, type InjectionKey } from 'vue';
import type {
  PracticeAnswerPreferences,
  PracticeDisplayPreferences,
  PracticeSoundPreferences,
} from 'src/models/practice-preferences';
import { PRACTICE_SETTINGS_TABS, type PracticeSettingsTab } from './settings-tabs';

export type PracticeSettingsField =
  | `answer.${keyof PracticeAnswerPreferences}`
  | `sound.${keyof PracticeSoundPreferences}`
  | 'sound.accent'
  | `display.${keyof PracticeDisplayPreferences}`
  | 'review'
  | 'shortcuts';

/** True when the dialog shows `field`. */
export type SettingsFieldFilter = (field: PracticeSettingsField) => boolean;

const FIELD_FILTER: InjectionKey<SettingsFieldFilter> = Symbol('practice-settings-fields');

/** A filter for `fields` (read when called, so a changed list applies at once). */
export function fieldFilter(
  fields: () => readonly PracticeSettingsField[] | undefined,
): SettingsFieldFilter {
  return (field) => fields()?.includes(field) ?? true;
}

/** The tabs that have at least one setting to show, in display order. */
export function shownTabs(
  fields: readonly PracticeSettingsField[] | undefined,
): PracticeSettingsTab[] {
  if (!fields) return [...PRACTICE_SETTINGS_TABS];
  return PRACTICE_SETTINGS_TABS.filter((tab) =>
    fields.some((field) => field === tab || field.startsWith(`${tab}.`)),
  );
}

/** For the dialog: the filter its tabs read. */
export function provideFieldFilter(filter: SettingsFieldFilter): void {
  provide(FIELD_FILTER, filter);
}

/** For a tab: whether a setting of it is shown (everything, outside a dialog). */
export function useFieldFilter(): SettingsFieldFilter {
  return inject(FIELD_FILTER, () => true);
}
