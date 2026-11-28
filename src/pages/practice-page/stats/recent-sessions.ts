import type { PracticeSession, PracticeSessionKind, WordSessionKind } from 'src/models/practice';

/** Sessions the statistics view lists (`GET /sessions?limit=`). */
export const RECENT_SESSION_LIMIT = 20;

/** One row of the recent-sessions list, every text ready to render. */
export interface SessionRow {
  id: number;
  title: string;
  /** Mode of a word session, kind of an activity; '' when the title already says it. */
  mode: string;
  date: string;
  duration: string;
  accuracy: string;
  /** An unfinished word session: the row reopens it. */
  resumable: boolean;
}

const WORD_SESSION_KINDS: ReadonlySet<PracticeSessionKind> = new Set<WordSessionKind>([
  'chapter',
  'review',
  'errors',
  'favorites',
]);

export function isWordSession(session: PracticeSession): boolean {
  return WORD_SESSION_KINDS.has(session.kind);
}

/** Unfinished means neither completed nor ended (SPEC 6.6); only word sessions can be reopened. */
export function isResumableWordSession(session: PracticeSession): boolean {
  return isWordSession(session) && !session.isCompleted && session.endedAt === undefined;
}
