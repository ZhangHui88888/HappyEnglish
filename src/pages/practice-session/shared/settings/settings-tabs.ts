/** Tabs of the practice settings dialog (prop `tab` of `PracticeSettingsDialog`), in display order. */
export type PracticeSettingsTab = 'answer' | 'sound' | 'display' | 'review' | 'shortcuts';

export const PRACTICE_SETTINGS_TABS: readonly PracticeSettingsTab[] = [
  'answer',
  'sound',
  'display',
  'review',
  'shortcuts',
];

export const isPracticeSettingsTab = (value: unknown): value is PracticeSettingsTab =>
  PRACTICE_SETTINGS_TABS.some((tab) => tab === value);
