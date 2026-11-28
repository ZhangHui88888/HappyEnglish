import type { PoolClient } from 'pg';
import type {
  PracticeSession,
  PracticeSessionKind,
  WordBookKind,
  WordSessionKind,
} from '../../../src/models/practice';
import { getPool } from '../../database';
import { HttpError } from '../../http-helpers';

/** A pool or a transaction client. */
export type Queryable = Pick<PoolClient, 'query'>;

export const WORD_SESSION_KINDS: readonly WordSessionKind[] = [
  'chapter',
  'review',
  'errors',
  'favorites',
];

export const PRACTICE_SESSION_KINDS: readonly PracticeSessionKind[] = [
  ...WORD_SESSION_KINDS,
  'listening',
  'typing',
  'drill',
];

// The book, chapter and material columns come from the joined rows: they are NULL when the
// referenced row is gone, so a deleted book never shows up as a dangling reference.
const SESSION_COLUMNS = `s.id::int AS id, s.kind, s.mode, s.title, s.local_date, s.started_at,
       s.ended_at, s.active_ms, s.total_items, s.completed_items, s.correct_items, s.wrong_items,
       s.is_completed, s.meta, s.chapter_position,
       b.id::int AS book_id, b.kind AS book_kind, b.title AS book_title, b.builtin_key,
       c.id::int AS chapter_id, c.position AS chapter_number, c.title AS chapter_title,
       m.id::int AS material_id, m.title AS material_title`;

const SESSION_FROM = `FROM practice_sessions s
  LEFT JOIN word_books b ON b.id = s.book_id
  LEFT JOIN word_book_chapters c ON c.id = s.chapter_id
  LEFT JOIN listening_materials m ON m.id = s.material_id`;

interface SessionRow {
  id: number;
  kind: string;
  mode: string;
  title: string;
  local_date: string;
  started_at: Date | string;
  ended_at: Date | string | null;
  active_ms: number;
  total_items: number;
  completed_items: number;
  correct_items: number;
  wrong_items: number;
  is_completed: boolean;
  meta: Record<string, unknown> | null;
  chapter_position: number | null;
  book_id: number | null;
  book_kind: string | null;
  book_title: string | null;
  builtin_key: string | null;
  chapter_id: number | null;
  chapter_number: number | null;
  chapter_title: string | null;
  material_id: number | null;
  material_title: string | null;
}

/** A session together with its stored, ordered word list (never sent to the client as is). */
export interface SessionRecord {
  session: PracticeSession;
  wordKeys: string[];
}

/** TIMESTAMPTZ columns arrive as Date objects; ISO strings pass through unchanged. */
export function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

export function isWordSessionKind(kind: string): kind is WordSessionKind {
  return (WORD_SESSION_KINDS as readonly string[]).includes(kind);
}

export function sessionNotFound(): HttpError {
  return new HttpError(404, 'session_not_found', '练习会话不存在');
}

function bookOf(row: SessionRow): Pick<PracticeSession, 'book'> {
  if (row.book_id === null || row.book_kind === null || row.book_title === null) return {};
  return {
    book: {
      id: row.book_id,
      kind: row.book_kind as WordBookKind,
      title: row.book_title,
      ...(row.builtin_key ? { builtinKey: row.builtin_key } : {}),
    },
  };
}

function chapterOf(row: SessionRow): Pick<PracticeSession, 'chapter' | 'chapterPosition'> {
  const position = row.chapter_position === null ? {} : { chapterPosition: row.chapter_position };
  if (row.chapter_id === null || row.chapter_number === null) return position;
  const title = row.chapter_title === null ? {} : { title: row.chapter_title };
  return { ...position, chapter: { id: row.chapter_id, position: row.chapter_number, ...title } };
}

function materialOf(row: SessionRow): Pick<PracticeSession, 'material'> {
  if (row.material_id === null || row.material_title === null) return {};
  return { material: { id: row.material_id, title: row.material_title } };
}

function toPracticeSession(row: SessionRow): PracticeSession {
  return {
    id: row.id,
    kind: row.kind as PracticeSessionKind,
    mode: row.mode,
    title: row.title,
    ...bookOf(row),
    ...chapterOf(row),
    ...materialOf(row),
    localDate: row.local_date,
    startedAt: toIsoString(row.started_at),
    ...(row.ended_at === null ? {} : { endedAt: toIsoString(row.ended_at) }),
    activeMs: row.active_ms,
    totalItems: row.total_items,
    completedItems: row.completed_items,
    correctItems: row.correct_items,
    wrongItems: row.wrong_items,
    isCompleted: row.is_completed,
    meta: row.meta ?? {},
  };
}

/** One session with its word list; 404 `session_not_found` when there is none. */
export async function requireSessionRecord(
  id: number,
  db: Queryable = getPool(),
): Promise<SessionRecord> {
  const { rows } = await db.query<SessionRow & { word_keys: string[] }>(
    `SELECT ${SESSION_COLUMNS}, s.word_keys ${SESSION_FROM} WHERE s.id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) throw sessionNotFound();
  return { session: toPracticeSession(row), wordKeys: row.word_keys };
}

/** Newest sessions first, as a total order `(started_at DESC, id DESC)`. */
export async function listRecentSessions(
  kind: PracticeSessionKind | undefined,
  limit: number,
): Promise<PracticeSession[]> {
  const { rows } = await getPool().query<SessionRow>(
    `SELECT ${SESSION_COLUMNS} ${SESSION_FROM}
      WHERE ($1::text IS NULL OR s.kind = $1)
      ORDER BY s.started_at DESC, s.id DESC
      LIMIT $2`,
    [kind ?? null, limit],
  );
  return rows.map(toPracticeSession);
}
