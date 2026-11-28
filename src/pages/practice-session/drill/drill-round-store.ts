/**
 * A running drill round kept in `sessionStorage` (per browser tab), so a reload of the same drill
 * URL (`…&seed=<n>`) restores it: the items, the answers so far, the typed answer and whether the
 * finished round was stored. A new round has a new seed, so an old round never comes back.
 */
import { onScopeDispose, watch } from 'vue';
import type { DrillOutcome, DrillResult } from 'src/services/practice/drills/drill-session';
import type { DrillItem } from 'src/services/practice/drills/drill-types';
import type { DrillPhase } from './drill-run-types';

export interface DrillRound {
  items: DrillItem[];
  results: DrillResult[];
  /** Index of the current item. */
  index: number;
  phase: DrillPhase;
  input: string;
  /** "Practise the missed items again" round. */
  subset: boolean;
  /** Active time of the round before the page went away. */
  activeMs: number;
  /** The finished round's activity session was stored. */
  saved: boolean;
}

const STORAGE_PREFIX = 'happyenglish-practice-drill-round:';
const PHASES: readonly DrillPhase[] = ['answering', 'revealed', 'finished'];
const OUTCOMES: readonly DrillOutcome[] = ['correct', 'wrong', 'skipped'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isText = (value: unknown): value is string => typeof value === 'string';

function isItem(value: unknown): value is DrillItem {
  return (
    isRecord(value) &&
    isText(value.answer) &&
    isText(value.spoken) &&
    Array.isArray(value.accepted) &&
    value.accepted.every(isText)
  );
}

function isResult(value: unknown): value is DrillResult {
  return (
    isRecord(value) &&
    isItem(value.item) &&
    isText(value.input) &&
    OUTCOMES.includes(value.outcome as DrillOutcome)
  );
}

function isRound(value: unknown): value is DrillRound {
  if (!isRecord(value) || !Array.isArray(value.items) || !Array.isArray(value.results))
    return false;
  const { items, results, index } = value;
  const inRange =
    Number.isInteger(index) && (index as number) >= 0 && (index as number) < items.length;
  return (
    inRange &&
    items.every(isItem) &&
    results.every(isResult) &&
    PHASES.includes(value.phase as DrillPhase) &&
    isText(value.input) &&
    typeof value.subset === 'boolean' &&
    typeof value.activeMs === 'number' &&
    typeof value.saved === 'boolean'
  );
}

/** The kept round of a run key; `undefined` when there is none or it cannot be read. */
export function readDrillRound(key: string): DrillRound | undefined {
  try {
    const stored = window.sessionStorage.getItem(STORAGE_PREFIX + key);
    const parsed: unknown = stored === null ? undefined : JSON.parse(stored);
    return isRound(parsed) ? parsed : undefined;
  } catch {
    // Storage blocked (private mode, policy) or a broken entry: start a new round.
    return undefined;
  }
}

function writeDrillRound(key: string, round: DrillRound): void {
  try {
    window.sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(round));
  } catch {
    // Without storage a reload starts a new round, as before.
  }
}

function clearDrillRound(key: string): void {
  try {
    window.sessionStorage.removeItem(STORAGE_PREFIX + key);
  } catch {
    // Nothing was kept.
  }
}

/**
 * Keeps the round in the tab's storage whenever `changes` change, and when the page goes away
 * (so its active time is current after a reload); the kept round goes with the run's scope (exit,
 * leaving the URL). Call it in the run's effect scope.
 */
export function keepRound(key: string, round: () => DrillRound, changes: () => unknown[]): void {
  const write = (): void => writeDrillRound(key, round());
  watch(changes, write);
  window.addEventListener('pagehide', write);
  onScopeDispose(() => {
    window.removeEventListener('pagehide', write);
    clearDrillRound(key);
  });
}
