import type { WordOutcome } from '../../../src/models/practice';
import { addDays } from '../../../src/utils/practice-dates';
import { scheduleReview } from '../learner/review-schedule';

/** The learner_words values the recording rules read and write (SPEC 6.7). */
export interface LearnerProgress {
  correctCount: number;
  wrongCount: number;
  streak: number;
  firstSeenAt: Date | null;
  firstSeenDate: string | null;
  lastSeenAt: Date | null;
  inErrorBook: boolean;
  lastWrongAt: Date | null;
  lastWrongDate: string | null;
  lastWrongInput: string | null;
  lastWrongMode: string | null;
  lastWrongBookId: number | null;
  lastWrongChapterId: number | null;
  isMastered: boolean;
  masteredAt: Date | null;
  inReview: boolean;
  reviewDueAt: Date | null;
  reviewDueDate: string | null;
  reviewCard: unknown;
  reviewCount: number;
}

/** What an attempt contributes once it has really been inserted. */
export interface RecordedAttempt {
  mode: string;
  wordOutcome: WordOutcome | null;
  answer: string | null;
}

export interface EffectContext {
  /** Kind of the session the attempts belong to. */
  kind: string;
  /** The session's book and chapter; null when the session has none. */
  bookId: number | null;
  chapterId: number | null;
  /** The batch's local date. */
  localDate: string;
  now: Date;
}

function countCorrect(
  progress: LearnerProgress,
  masteredBySchedule: boolean,
  context: EffectContext,
): LearnerProgress {
  const becomesMastered = masteredBySchedule && !progress.isMastered;
  return {
    ...progress,
    correctCount: progress.correctCount + 1,
    streak: progress.streak + 1,
    // Only a mistake-book session takes a word out of the mistake book.
    inErrorBook: context.kind === 'errors' ? false : progress.inErrorBook,
    isMastered: progress.isMastered || masteredBySchedule,
    masteredAt: becomesMastered ? context.now : progress.masteredAt,
  };
}

function countWrong(
  progress: LearnerProgress,
  attempt: RecordedAttempt,
  context: EffectContext,
): LearnerProgress {
  // Book and chapter travel together, so the display never pairs a book with another book's chapter.
  const place =
    context.bookId === null
      ? {}
      : { lastWrongBookId: context.bookId, lastWrongChapterId: context.chapterId };
  return {
    ...progress,
    wrongCount: progress.wrongCount + 1,
    streak: 0,
    inErrorBook: true,
    lastWrongAt: context.now,
    lastWrongDate: context.localDate,
    lastWrongInput: attempt.answer,
    lastWrongMode: attempt.mode,
    ...place,
    // A wrong answer un-masters the word; the Again card below puts it back into review.
    isMastered: false,
    masteredAt: null,
  };
}

function applyOutcome(
  progress: LearnerProgress,
  attempt: RecordedAttempt,
  context: EffectContext,
): LearnerProgress {
  const isCorrect = attempt.wordOutcome === 'correct';
  const review = scheduleReview(progress.reviewCard, isCorrect, context.now);
  const scheduled: LearnerProgress = {
    ...progress,
    reviewCard: review.card,
    reviewDueAt: review.dueAt,
    reviewDueDate: addDays(context.localDate, review.intervalDays),
    reviewCount: progress.reviewCount + 1,
  };
  const counted = isCorrect
    ? countCorrect(scheduled, review.mastered, context)
    : countWrong(scheduled, attempt, context);
  // A mastered word never waits in the review queue; every other answered word does.
  return { ...counted, inReview: !counted.isMastered };
}

/**
 * The learner state after the attempts of one word that were really inserted, in batch order.
 * Every attempt marks the word as seen; only an attempt with `wordOutcome` changes counters,
 * the mistake book, mastery and the review schedule. No attempts → the state is unchanged.
 */
export function applyAttempts(
  progress: LearnerProgress,
  attempts: readonly RecordedAttempt[],
  context: EffectContext,
): LearnerProgress {
  if (attempts.length === 0) return progress;
  const seen: LearnerProgress = {
    ...progress,
    lastSeenAt: context.now,
    firstSeenAt: progress.firstSeenAt ?? context.now,
    firstSeenDate: progress.firstSeenDate ?? context.localDate,
  };
  return attempts.reduce(
    (current, attempt) =>
      attempt.wordOutcome === null ? current : applyOutcome(current, attempt, context),
    seen,
  );
}
