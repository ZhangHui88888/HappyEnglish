import type { ComputedRef, Ref, ShallowRef } from 'vue';
import type { DrillResult, DrillSummary } from 'src/services/practice/drills/drill-session';
import type { DrillItem, DrillType } from 'src/services/practice/drills/drill-types';
import type { PracticeRun } from 'src/services/practice/shared/active-runs';
import type { DrillAudioState } from './drill-audio';
import type { DrillSaveState } from './drill-save';

/** `answering` an item, its answer `revealed`, or the run `finished` (summary). */
export type DrillPhase = 'answering' | 'revealed' | 'finished';

export interface DrillRunConfig {
  type: DrillType;
  count: number;
  /** Stored with the result: the drill's name in the UI language. */
  title: string;
  /**
   * Round seed of the URL: the first items come from it, and the round is kept in the tab's
   * storage so a reload restores it. Without one a reload starts a new round.
   */
  seed?: number;
}

/** Everything a drill session shows and does; it outlives the view (SPEC rule 18). */
export interface DrillRun extends PracticeRun {
  items: ShallowRef<readonly DrillItem[]>;
  phase: Ref<DrillPhase>;
  /** Text of the answer input. */
  input: Ref<string>;
  /** One per finished item, in run order. */
  results: ShallowRef<readonly DrillResult[]>;
  current: ComputedRef<DrillItem | undefined>;
  summary: ComputedRef<DrillSummary>;
  audio: Ref<DrillAudioState>;
  /** `practice.apiErrors` code of the last audio error; '' otherwise. */
  audioError: Ref<string>;
  /** The speech service reported that it is down. */
  ttsDown: Ref<boolean>;
  /** Active time of the finished run, as stored. */
  activeMs: Ref<number>;
  saveState: ComputedRef<DrillSaveState>;
  saveError: Ref<unknown>;
  retrySave: () => Promise<void>;
  /** Plays the current item (again). */
  play: () => Promise<void>;
  /** The input changed: counts as activity, submits when auto-submit is on and it is right. */
  typed: () => void;
  submit: () => void;
  /** "I don't know": a wrong answer without input. */
  giveUp: () => void;
  /** The audio failed: leaves the item out of the score and moves on. */
  skip: () => void;
  next: () => void;
  /** After the summary: the missed items again, or fresh items. */
  restart: (scope: 'all' | 'missed') => void;
  markActive: () => void;
}
