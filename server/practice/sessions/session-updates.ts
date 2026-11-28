import type {
  ActivitySessionKind,
  PracticeSession,
  PracticeSessionKind,
} from '../../../src/models/practice';
import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import { withTransaction } from '../../database';
import { intInRange, localDateParam, requiredString } from '../../http-helpers';
import {
  clampedNumber,
  COUNTER_FIELDS,
  invalid,
  oneOf,
  optionalBoolean,
  optionalId,
  optionalMeta,
  parseCounters,
  type SessionCounters,
} from './session-input';
import { reclassifyAsStudySession } from './session-queries';
import {
  listRecentSessions,
  PRACTICE_SESSION_KINDS,
  requireSessionRecord,
  sessionNotFound,
  type Queryable,
} from './session-record';

const ACTIVITY_SESSION_KINDS: readonly ActivitySessionKind[] = ['listening', 'typing', 'drill'];
const DEFAULT_LIST_LIMIT = 20;
const MAX_MODE_LENGTH = 40;
const MAX_TITLE_LENGTH = 200;

const LOCK_SESSION_SQL = `SELECT kind, is_completed, meta @> '{"studyMode": true}' AS study_mode
  FROM practice_sessions WHERE id = $1 FOR UPDATE`;

interface LockedSession {
  kind: string;
  is_completed: boolean;
  study_mode: boolean;
}

// Completing is one-way and sets ended_at only when the session has none yet.
const PATCH_SESSION_SQL = `UPDATE practice_sessions SET
       active_ms = active_ms + $2,
       total_items = COALESCE($3, total_items),
       completed_items = COALESCE($4, completed_items),
       correct_items = COALESCE($5, correct_items),
       wrong_items = COALESCE($6, wrong_items),
       is_completed = is_completed OR $7,
       ended_at = CASE WHEN $7 THEN COALESCE(ended_at, now()) ELSE ended_at END,
       meta = meta || $8::jsonb
 WHERE id = $1`;

const INSERT_ACTIVITY_SQL = `INSERT INTO practice_sessions
  (kind, mode, title, material_id, local_date, ended_at, active_ms, total_items,
   completed_items, correct_items, wrong_items, is_completed, meta)
  VALUES ($1, $2, $3, $4, $5::date, now(), $6, $7, $8, $9, $10, $11, $12::jsonb)
  RETURNING id::int AS id`;

const DAILY_TIME_SQL = `INSERT INTO practice_daily_time (local_date, kind, active_ms, sessions)
  VALUES ($1::date, $2, $3, $4)
  ON CONFLICT (local_date, kind) DO UPDATE SET
    active_ms = practice_daily_time.active_ms + EXCLUDED.active_ms,
    sessions = practice_daily_time.sessions + EXCLUDED.sessions`;

interface DailyTime {
  localDate: string;
  kind: string;
  activeMs: number;
  sessions: number;
}

/** Adds time and completed sessions to the day's row of that kind (SPEC 6.8 statistics). */
async function addDailyTime(client: Queryable, entry: DailyTime): Promise<void> {
  if (entry.activeMs <= 0 && entry.sessions <= 0) return;
  await client.query(DAILY_TIME_SQL, [entry.localDate, entry.kind, entry.activeMs, entry.sessions]);
}

function counterValues(counters: SessionCounters, fallback: number | null): Array<number | null> {
  return COUNTER_FIELDS.map((field) => counters[field] ?? fallback);
}

/** The patch marks a chapter session as studied with the word shown for the first time. */
function becomesStudySession(current: LockedSession, meta: Record<string, unknown>): boolean {
  return meta.studyMode === true && current.kind === 'chapter' && !current.study_mode;
}

/**
 * PATCH /sessions/:id: adds `activeMsDelta` (capped at 120 000) to the session and to the day's
 * practice time, overwrites the given counters, shallow-merges meta; `isCompleted: true` sets
 * ended_at and counts the session for the day exactly once. A chapter session that turns into a
 * study-mode session is reclassified first (`reclassifyAsStudySession`).
 */
export async function patchSession(
  id: number,
  body: Record<string, unknown>,
): Promise<PracticeSession> {
  const localDate = localDateParam(body.localDate, 'localDate');
  const delta = clampedNumber(
    body.activeMsDelta,
    'activeMsDelta',
    PRACTICE_LIMITS.activeMsPerPatch,
  );
  const counters = parseCounters(body);
  const complete = optionalBoolean(body.isCompleted, 'isCompleted') ?? false;
  const meta = optionalMeta(body.meta) ?? {};
  return withTransaction(async (client) => {
    const { rows } = await client.query<LockedSession>(LOCK_SESSION_SQL, [id]);
    const current = rows[0];
    if (!current) throw sessionNotFound();
    if (becomesStudySession(current, meta)) await reclassifyAsStudySession(id, client);
    const activeMs = delta ?? 0;
    await client.query(PATCH_SESSION_SQL, [
      id,
      activeMs,
      ...counterValues(counters, null),
      complete,
      JSON.stringify(meta),
    ]);
    const sessions = complete && !current.is_completed ? 1 : 0;
    await addDailyTime(client, { localDate, kind: current.kind, activeMs, sessions });
    return (await requireSessionRecord(id, client)).session;
  });
}

function activityTitle(value: unknown): string {
  if (typeof value !== 'string') throw invalid('title 必须是字符串');
  const title = value.trim();
  if (title.length > MAX_TITLE_LENGTH) throw invalid(`title 不能超过 ${MAX_TITLE_LENGTH} 个字符`);
  return title;
}

/**
 * POST /activity-sessions: one finished listening, typing or drill run (SPEC 6.13, 6.14). Its
 * active time (at most 4 h) goes to the day's practice time; a completed run counts a session.
 */
export async function createActivitySession(
  body: Record<string, unknown>,
): Promise<PracticeSession> {
  const kind = oneOf(body.kind, ACTIVITY_SESSION_KINDS, 'kind');
  const localDate = localDateParam(body.localDate, 'localDate');
  const activeMs = clampedNumber(body.activeMs, 'activeMs', PRACTICE_LIMITS.activityActiveMs) ?? 0;
  const isCompleted = optionalBoolean(body.isCompleted, 'isCompleted') ?? false;
  const params = [
    kind,
    requiredString(body.mode, 'mode', MAX_MODE_LENGTH),
    activityTitle(body.title),
    optionalId(body.materialId, 'materialId') ?? null,
    localDate,
    activeMs,
    ...counterValues(parseCounters(body), 0),
    isCompleted,
    JSON.stringify(optionalMeta(body.meta) ?? {}),
  ];
  return withTransaction(async (client) => {
    const { rows } = await client.query<{ id: number }>(INSERT_ACTIVITY_SQL, params);
    const id = rows[0]?.id;
    if (id === undefined) throw new Error('练习记录保存失败');
    await addDailyTime(client, { localDate, kind, activeMs, sessions: isCompleted ? 1 : 0 });
    return (await requireSessionRecord(id, client)).session;
  });
}

/** GET /sessions: `?kind=` (optional) and `?limit=` (default 20, at most 100). */
export function listSessions(query: URLSearchParams): Promise<PracticeSession[]> {
  const kindParam = query.get('kind');
  const kind: PracticeSessionKind | undefined = kindParam
    ? oneOf(kindParam, PRACTICE_SESSION_KINDS, 'kind')
    : undefined;
  const limit = intInRange(
    query.get('limit'),
    'limit',
    1,
    PRACTICE_LIMITS.sessionListLimit,
    DEFAULT_LIST_LIMIT,
  );
  return listRecentSessions(kind, limit);
}
