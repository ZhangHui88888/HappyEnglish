import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { ReviewSummary } from 'src/models/practice';

/**
 * What the review card offers. `ready`: words are due and today's limit allows more;
 * `limitReached`: words are due but today's limit is used up; `nothingDue`: words are in review,
 * none of them due yet; `noneInReview`: nothing is scheduled at all.
 */
export type ReviewCardStatus = 'ready' | 'limitReached' | 'nothingDue' | 'noneInReview';

export interface ReviewCardState {
  status: ReviewCardStatus;
  /** Words the start button asks for (0 unless `ready`). */
  sessionSize: number;
}

/**
 * State of the review card for a summary. Like the server, "nothing due" wins over "daily limit
 * reached". A session takes every due word the limit still allows, at most one session's maximum.
 */
export function reviewCardState(summary: ReviewSummary): ReviewCardState {
  if (summary.dueNow <= 0) {
    return { status: summary.inReview > 0 ? 'nothingDue' : 'noneInReview', sessionSize: 0 };
  }
  if (summary.remainingToday <= 0) return { status: 'limitReached', sessionSize: 0 };
  return {
    status: 'ready',
    sessionSize: Math.min(
      summary.dueNow,
      summary.remainingToday,
      PRACTICE_LIMITS.reviewSessionSize.max,
    ),
  };
}
