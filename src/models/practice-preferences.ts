import type { WordSessionMode } from './practice';

export interface PracticeAnswerPreferences {
  wrongLoop: boolean;
  requireCorrection: boolean;
  keepAnswerVisible: boolean;
  autoSubmit: boolean;
  shuffle: boolean;
  continuous: boolean;
  continuousGapSeconds: number;
  playRate: number;
  playCount: number;
}

export interface PracticeSoundPreferences {
  keySound: boolean;
  resultSound: boolean;
  completeSound: boolean;
  volume: number;
  autoPlayOnLookup: boolean;
}

export interface PracticeDisplayPreferences {
  studyMode: boolean;
  showExample: boolean;
  showPhonetic: boolean;
  showMeaning: boolean;
  showSyllables: boolean;
  fontScale: number;
}

export interface PracticeReviewPreferences {
  dailyLimit: number;
  addFavoritesToReview: boolean;
}

export interface PracticeWalkmanPreferences {
  gapSeconds: number;
  loop: boolean;
  showMeaning: boolean;
}

export interface PracticeListeningPreferences {
  playRate: number;
  slowRate: number;
  autoPlay: boolean;
  showSource: boolean;
}

export interface PracticePreferences {
  answer: PracticeAnswerPreferences;
  sound: PracticeSoundPreferences;
  display: PracticeDisplayPreferences;
  review: PracticeReviewPreferences;
  walkman: PracticeWalkmanPreferences;
  listening: PracticeListeningPreferences;
  lastWordMode: WordSessionMode;
  /** actionId → key combo; only user overrides are stored. */
  shortcuts: Record<string, string>;
}

export type PracticePreferenceSection =
  | 'answer'
  | 'sound'
  | 'display'
  | 'review'
  | 'walkman'
  | 'listening';
