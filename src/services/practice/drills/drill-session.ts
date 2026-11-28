/** Pure results of a drill run: judging an answer, the summary and the stored activity. */
import type { StartActivitySessionInput } from 'src/models/practice';
import { isDrillAnswerCorrect } from './drill-answer';
import type { DrillItem, DrillType } from './drill-types';

/** `skipped`: the audio could not be played and the item was left out of the score. */
export type DrillOutcome = 'correct' | 'wrong' | 'skipped';

export interface DrillResult {
  item: DrillItem;
  outcome: DrillOutcome;
  /** What was typed, trimmed; '' after "I don't know" and for skipped items. */
  input: string;
}

export interface DrillSummary {
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  /** correct / (correct + wrong); `null` when nothing was answered. */
  accuracy: number | null;
  /** Wrong and skipped results, in run order. */
  missed: DrillResult[];
}

export interface DrillActivity {
  type: DrillType;
  /** Stored data title of the run (the drill's name in the UI language when it ended). */
  title: string;
  localDate: string;
  activeMs: number;
  summary: DrillSummary;
  /** The run repeated the missed items of an earlier run. */
  subset: boolean;
}

export function judgeDrillAnswer(item: DrillItem, input: string): DrillResult {
  const outcome = isDrillAnswerCorrect(input, item.accepted) ? 'correct' : 'wrong';
  return { item, outcome, input: input.trim() };
}

export function summarizeDrill(results: readonly DrillResult[]): DrillSummary {
  const count = (outcome: DrillOutcome): number =>
    results.filter((result) => result.outcome === outcome).length;
  const correct = count('correct');
  const wrong = count('wrong');
  return {
    total: results.length,
    correct,
    wrong,
    skipped: count('skipped'),
    accuracy: correct + wrong > 0 ? correct / (correct + wrong) : null,
    missed: results.filter((result) => result.outcome !== 'correct'),
  };
}

/** The one `POST /activity-sessions` body of a finished run; nothing goes to learner words. */
export function drillActivityInput(activity: DrillActivity): StartActivitySessionInput {
  const { summary } = activity;
  return {
    kind: 'drill',
    mode: activity.type,
    title: activity.title,
    localDate: activity.localDate,
    activeMs: activity.activeMs,
    isCompleted: true,
    totalItems: summary.total,
    completedItems: summary.total,
    correctItems: summary.correct,
    wrongItems: summary.wrong,
    meta: {
      skippedItems: summary.skipped,
      missed: summary.missed.map((result) => result.item.answer),
      ...(activity.subset ? { subset: true } : {}),
    },
  };
}
