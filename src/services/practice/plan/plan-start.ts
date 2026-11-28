/**
 * Which chapter "Start" opens for a vocabulary task (SPEC 6.16): the first listed chapter without
 * a completed session today.
 */
import type { PracticeSession, WordChapterRef } from 'src/models/practice';

/** A completed chapter session that counts as practice (SPEC 6.8: no walkman, subset or study mode). */
export function isRegularCompletedSession(session: PracticeSession): boolean {
  return (
    session.kind === 'chapter' &&
    session.isCompleted &&
    session.mode !== 'walkman' &&
    session.meta.subset !== true &&
    session.meta.studyMode !== true
  );
}

/** Ids of the chapters that have a completed regular session dated `date`. */
export function chaptersCompletedOn(
  sessions: readonly PracticeSession[],
  date: string,
): Set<number> {
  const ids = new Set<number>();
  for (const session of sessions) {
    const chapterId = session.chapter?.id;
    if (
      chapterId !== undefined &&
      session.localDate === date &&
      isRegularCompletedSession(session)
    ) {
      ids.add(chapterId);
    }
  }
  return ids;
}

/**
 * The chapter to start: the first of `positions` (in their listed order) whose chapter still
 * exists and is not in `doneIds`; when every listed chapter is done, the first listed one.
 */
export function pickStartChapter<T extends WordChapterRef>(
  chapters: readonly T[],
  positions: readonly number[],
  doneIds: ReadonlySet<number>,
): T | undefined {
  const byPosition = new Map(chapters.map((chapter) => [chapter.position, chapter]));
  const listed = positions
    .map((position) => byPosition.get(position))
    .filter((chapter): chapter is T => chapter !== undefined);
  return listed.find((chapter) => !doneIds.has(chapter.id)) ?? listed[0];
}
