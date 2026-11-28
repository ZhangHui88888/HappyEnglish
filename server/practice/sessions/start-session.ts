import type {
  AnsweredStep,
  PracticeSession,
  PracticeWord,
  WordOutcome,
  WordSessionState,
  WordStepMode,
} from '../../../src/models/practice';
import { getPool, withTransaction } from '../../database';
import { reviewableWordKeys } from './review-resume';
import { parseStartRequest, type StartSessionRequest } from './session-input';
import { noWordsAvailable, planSession, type SessionPlan } from './session-plans';
import { endReplacedSessions, type ReplacedSessions } from './session-queries';
import {
  isWordSessionKind,
  requireSessionRecord,
  sessionNotFound,
  type Queryable,
} from './session-record';
import { buildSessionWords, canPractise, shuffled, sourcesForKeys } from './session-words';

interface SkippedCounts {
  skippedMastered: number;
  skippedWithoutDefinition: number;
}

const RESERVE_ID_SQL = `SELECT nextval(pg_get_serial_sequence('practice_sessions', 'id'))::int AS id`;

const INSERT_SESSION_SQL = `INSERT INTO practice_sessions
  (id, kind, mode, title, book_id, chapter_id, chapter_position, word_keys, local_date,
   total_items, meta)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8::text[], $9::date, $10, $11::jsonb)`;

const MARK_BOOK_STUDIED_SQL = `UPDATE word_books
   SET in_library = TRUE, last_studied_at = now(), last_chapter_id = $2
 WHERE id = $1`;

const NEXT_CHAPTER_SQL = `SELECT n.id::int AS id
  FROM word_book_chapters c
  JOIN word_book_chapters n ON n.book_id = c.book_id AND n.position > c.position
 WHERE c.id = $1
 ORDER BY n.position
 LIMIT 1`;

const ANSWERED_SQL = `SELECT word_key, mode, is_correct, answer, word_outcome
  FROM practice_attempts
 WHERE session_id = $1 AND is_first_try
 ORDER BY created_at, id`;

interface AnsweredRow {
  word_key: string;
  mode: string;
  is_correct: boolean;
  answer: string | null;
  word_outcome: string | null;
}

async function findNextChapterId(chapterId: number): Promise<number | undefined> {
  const { rows } = await getPool().query<{ id: number }>(NEXT_CHAPTER_SQL, [chapterId]);
  return rows[0]?.id;
}

function toAnsweredStep(row: AnsweredRow): AnsweredStep {
  return {
    wordKey: row.word_key,
    mode: row.mode as WordStepMode,
    isCorrect: row.is_correct,
    ...(row.answer === null ? {} : { answer: row.answer }),
    ...(row.word_outcome === null ? {} : { wordOutcome: row.word_outcome as WordOutcome }),
  };
}

async function loadAnswered(sessionId: number): Promise<AnsweredStep[]> {
  const { rows } = await getPool().query<AnsweredRow>(ANSWERED_SQL, [sessionId]);
  return rows.map(toAnsweredStep);
}

/** Skip counts are stored in meta at creation so the rebuilt state reports them too. */
function metaCount(meta: Record<string, unknown>, key: keyof SkippedCounts): number {
  const value = meta[key];
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

function sessionMeta(plan: SessionPlan, skipped: SkippedCounts): Record<string, unknown> {
  return {
    ...(plan.subset ? { subset: true } : {}),
    ...(skipped.skippedMastered > 0 ? { skippedMastered: skipped.skippedMastered } : {}),
    ...(skipped.skippedWithoutDefinition > 0
      ? { skippedWithoutDefinition: skipped.skippedWithoutDefinition }
      : {}),
  };
}

function toState(
  session: PracticeSession,
  words: PracticeWord[],
  answered: AnsweredStep[],
  nextChapterId: number | undefined,
): WordSessionState {
  return {
    session,
    words,
    answered,
    skippedWithoutDefinition: metaCount(session.meta, 'skippedWithoutDefinition'),
    skippedMastered: metaCount(session.meta, 'skippedMastered'),
    ...(nextChapterId === undefined ? {} : { nextChapterId }),
  };
}

/**
 * The unfinished sessions the new one replaces: same kind; for a chapter, same chapter and same
 * class (a walkman or subset run is not regular; study mode is only known from a later PATCH).
 */
function replacedBy(request: StartSessionRequest, plan: SessionPlan): ReplacedSessions | undefined {
  if (request.kind !== 'chapter') return { kind: request.kind };
  if (!plan.chapter) return undefined;
  const regular = request.mode !== 'walkman' && !plan.subset;
  return { kind: 'chapter', chapterId: plan.chapter.id, regular };
}

async function saveSession(
  client: Queryable,
  id: number,
  request: StartSessionRequest,
  plan: SessionPlan,
  words: PracticeWord[],
  skipped: SkippedCounts,
): Promise<void> {
  const { book, chapter } = plan;
  const replaced = replacedBy(request, plan);
  if (replaced) await endReplacedSessions(replaced, client);
  await client.query(INSERT_SESSION_SQL, [
    id,
    request.kind,
    request.mode,
    plan.title,
    book?.id ?? null,
    chapter?.id ?? null,
    chapter?.position ?? null,
    words.map((word) => word.wordKey),
    request.localDate,
    words.length,
    JSON.stringify(sessionMeta(plan, skipped)),
  ]);
  if (book) await client.query(MARK_BOOK_STUDIED_SQL, [book.id, chapter?.id ?? null]);
}

/**
 * POST /sessions (SPEC 6.6): picks the words, builds them with options seeded by the new
 * session's id, drops words the mode cannot use, stores the ordered word list, ends the older
 * unfinished sessions it replaces and, for a chapter, marks the book as studied.
 */
export async function startWordSession(body: Record<string, unknown>): Promise<WordSessionState> {
  const request = parseStartRequest(body);
  const plan = await planSession(request);
  const sources = request.shuffle ? shuffled(plan.sources) : plan.sources;
  const { rows } = await getPool().query<{ id: number }>(RESERVE_ID_SQL);
  const id = rows[0]?.id;
  if (id === undefined) throw new Error('无法分配练习会话编号');
  const context = {
    sessionId: id,
    mode: request.mode,
    ...(plan.book ? { bookId: plan.book.id } : {}),
  };
  const built = await buildSessionWords(sources, context);
  const words = built.filter((word) => canPractise(word, request.mode));
  if (words.length === 0) throw noWordsAvailable();
  const skipped = {
    skippedMastered: plan.skippedMastered,
    skippedWithoutDefinition: built.length - words.length,
  };
  await withTransaction((client) => saveSession(client, id, request, plan, words, skipped));
  const { session } = await requireSessionRecord(id);
  const nextChapterId = plan.chapter ? await findNextChapterId(plan.chapter.id) : undefined;
  return toState(session, words, [], nextChapterId);
}

/**
 * GET /sessions/:id: the word session rebuilt from its stored word list. A review session keeps
 * only the words it may still review (`reviewableWordKeys`).
 */
export async function loadWordSessionState(id: number): Promise<WordSessionState> {
  const { session, wordKeys } = await requireSessionRecord(id);
  if (!isWordSessionKind(session.kind)) throw sessionNotFound();
  const answered = await loadAnswered(id);
  const keys =
    session.kind === 'review' ? await reviewableWordKeys(session, wordKeys, answered) : wordKeys;
  const sources = await sourcesForKeys(keys, session.chapter?.id);
  const context = {
    sessionId: id,
    mode: session.mode,
    ...(session.book ? { bookId: session.book.id } : {}),
  };
  const [words, nextChapterId] = await Promise.all([
    buildSessionWords(sources, context),
    session.chapter ? findNextChapterId(session.chapter.id) : Promise.resolve(undefined),
  ]);
  return toState(session, words, answered, nextChapterId);
}
