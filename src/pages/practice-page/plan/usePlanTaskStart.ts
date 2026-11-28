import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { PlanTask, PlanTaskResource } from 'src/models/practice-plan';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { reviewCardState } from 'src/pages/practice-page/stats/review-card-state';
import { PracticeApi } from 'src/services/practice-api';
import { chaptersCompletedOn, pickStartChapter } from 'src/services/practice/plan/plan-start';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { toLocalDate } from 'src/utils/practice-dates';

/**
 * "Start" of a plan task (SPEC 6.16 / §7 launch rules): vocabulary → the first listed chapter
 * without a completed session today (its unfinished session when it has one); review → a review
 * session of the size the review card offers; listening → the material in marking mode;
 * typing → the Typing view. Rejects with the `ApiError` of a failed request.
 */
export function usePlanTaskStart(): { start: (task: PlanTask) => Promise<void> } {
  const navigation = usePracticeNavigation();
  const store = usePracticePreferencesStore();

  /** Ids of today's practised chapters; only needed when the task lists more than one. */
  const doneToday = async (positions: readonly number[]): Promise<Set<number>> => {
    if (positions.length < 2) return new Set();
    const { sessions } = await PracticeApi.listSessions({
      kind: 'chapter',
      limit: PRACTICE_LIMITS.sessionListLimit,
    });
    return chaptersCompletedOn(sessions, toLocalDate());
  };

  const startVocabulary = async ({ bookId, chapterPositions = [] }: PlanTaskResource) => {
    if (bookId === undefined) return navigation.openView('books');
    if (chapterPositions.length === 0) return navigation.openBook(bookId);
    const [{ book }, done] = await Promise.all([
      PracticeApi.getBook(bookId),
      doneToday(chapterPositions),
    ]);
    const chapter = pickStartChapter(book.chapters, chapterPositions, done);
    if (!chapter) return navigation.openBook(bookId);
    if (chapter.unfinishedSessionId !== undefined) {
      return navigation.openWordSession(chapter.unfinishedSessionId);
    }
    await navigation.startWordSession({ kind: 'chapter', bookId, chapterId: chapter.id });
  };

  /**
   * The review card's size rule (every due word today's limit allows, at most one session's
   * maximum). With nothing to review the server's refusal explains why, inline on the task.
   */
  const startReview = async (): Promise<void> => {
    const summary = await PracticeApi.getReviewSummary({
      dailyLimit: store.preferences.review.dailyLimit,
    });
    const { sessionSize } = reviewCardState(summary);
    await navigation.startWordSession({
      kind: 'review',
      ...(sessionSize > 0 ? { limit: sessionSize } : {}),
    });
  };

  /** Listening and typing tasks only open a page. */
  const openPage = (task: PlanTask): void => {
    const { materialId } = task.resource;
    if (task.taskType === 'typing') navigation.openView('typing');
    if (task.taskType !== 'listening') return;
    if (materialId === undefined) navigation.openView('listening');
    else navigation.openListening({ materialId, mode: 'marking' });
  };

  const start = (task: PlanTask): Promise<void> => {
    if (task.taskType === 'vocabulary') return startVocabulary(task.resource);
    if (task.taskType === 'review') return startReview();
    openPage(task);
    return Promise.resolve();
  };

  return { start };
}
