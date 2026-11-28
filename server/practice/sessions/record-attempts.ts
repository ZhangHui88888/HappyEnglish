import type { PoolClient } from 'pg';
import type { LearnerWordState, WordSessionMode } from '../../../src/models/practice';
import { MODE_STEPS } from '../../../src/constants/practice';
import { withTransaction } from '../../database';
import { ensureLearnerWords, loadLearnerStates } from '../learner/learner-state';
import { applyAttempts, type EffectContext, type LearnerProgress } from './attempt-effects';
import { parseAttemptBatch, type AttemptBatch, type AttemptRecord } from './attempt-input';
import { invalid } from './session-input';
import {
  isWordSessionKind,
  requireSessionRecord,
  sessionNotFound,
  type SessionRecord,
} from './session-record';
import { sourcesForKeys } from './session-words';

/** learner_words column of every progress field (read with FOR UPDATE, written back whole). */
const PROGRESS_COLUMNS: Readonly<Record<keyof LearnerProgress, string>> = {
  correctCount: 'correct_count',
  wrongCount: 'wrong_count',
  streak: 'streak',
  firstSeenAt: 'first_seen_at',
  firstSeenDate: 'first_seen_date',
  lastSeenAt: 'last_seen_at',
  inErrorBook: 'in_error_book',
  lastWrongAt: 'last_wrong_at',
  lastWrongDate: 'last_wrong_date',
  lastWrongInput: 'last_wrong_input',
  lastWrongMode: 'last_wrong_mode',
  lastWrongBookId: 'last_wrong_book_id',
  lastWrongChapterId: 'last_wrong_chapter_id',
  isMastered: 'is_mastered',
  masteredAt: 'mastered_at',
  inReview: 'in_review',
  reviewDueAt: 'review_due_at',
  reviewDueDate: 'review_due_date',
  reviewCard: 'review_card',
  reviewCount: 'review_count',
};

const PROGRESS_FIELDS = Object.keys(PROGRESS_COLUMNS) as Array<keyof LearnerProgress>;
const BIGINT_COLUMNS: ReadonlySet<string> = new Set([
  'last_wrong_book_id',
  'last_wrong_chapter_id',
]);

const PROGRESS_SELECT = PROGRESS_FIELDS.map((field) => {
  const column = PROGRESS_COLUMNS[field];
  return `${column}${BIGINT_COLUMNS.has(column) ? '::int' : ''} AS "${field}"`;
}).join(', ');

const EXISTING_WORDS_SQL = 'SELECT word_key FROM learner_words WHERE word_key = ANY($1::text[])';

// Row locks in word_key order, so two batches touching the same words cannot deadlock.
const LOCK_WORDS_SQL = `SELECT word_key, headword, ${PROGRESS_SELECT}
  FROM learner_words
 WHERE word_key = ANY($1::text[])
 ORDER BY word_key
   FOR UPDATE`;

// No conflict target: a retried client id and a second outcome for the same word of the same
// session (uq_practice_attempts_outcome) are both skipped instead of failing the whole batch.
const INSERT_ATTEMPT_SQL = `INSERT INTO practice_attempts
  (session_id, client_id, word_key, headword, mode, is_correct, is_first_try, word_outcome,
   answer, response_ms, local_date)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::date)
  ON CONFLICT DO NOTHING
  RETURNING id`;

const UPDATE_PROGRESS_SQL = `UPDATE learner_words SET ${PROGRESS_FIELDS.map(
  (field, index) => `${PROGRESS_COLUMNS[field]} = $${index + 2}`,
).join(', ')}, updated_at = now() WHERE word_key = $1`;

interface LockedWord {
  headword: string;
  progress: LearnerProgress;
}

function assertAttemptsFit({ session, wordKeys }: SessionRecord, batch: AttemptBatch): void {
  if (!isWordSessionKind(session.kind)) throw sessionNotFound();
  const steps: readonly string[] = MODE_STEPS[session.mode as WordSessionMode] ?? [];
  const sessionWords = new Set(wordKeys);
  for (const attempt of batch.attempts) {
    if (!sessionWords.has(attempt.wordKey)) throw invalid('作答的单词不属于本次练习');
    if (!steps.includes(attempt.mode)) throw invalid('作答方式与练习模式不符');
  }
}

/** Creates the learner rows still missing (SPEC 6.7 step 1); existing rows stay untouched. */
async function ensureRows(
  record: SessionRecord,
  wordKeys: string[],
  client: PoolClient,
): Promise<void> {
  const { rows } = await client.query<{ word_key: string }>(EXISTING_WORDS_SQL, [wordKeys]);
  const existing = new Set(rows.map((row) => row.word_key));
  const missing = wordKeys.filter((key) => !existing.has(key)).sort();
  if (missing.length === 0) return;
  await ensureLearnerWords(await sourcesForKeys(missing, record.session.chapter?.id), client);
}

async function lockWords(wordKeys: string[], client: PoolClient): Promise<Map<string, LockedWord>> {
  const { rows } = await client.query<LearnerProgress & { word_key: string; headword: string }>(
    LOCK_WORDS_SQL,
    [wordKeys],
  );
  return new Map(
    rows.map(({ word_key: wordKey, headword, ...progress }) => [wordKey, { headword, progress }]),
  );
}

/** Inserts every attempt; only the ones really inserted (not retries) are returned. */
async function insertAttempts(
  sessionId: number,
  batch: AttemptBatch,
  words: Map<string, LockedWord>,
  client: PoolClient,
): Promise<AttemptRecord[]> {
  const inserted: AttemptRecord[] = [];
  for (const attempt of batch.attempts) {
    const { rows } = await client.query(INSERT_ATTEMPT_SQL, [
      sessionId,
      attempt.clientId,
      attempt.wordKey,
      words.get(attempt.wordKey)?.headword ?? attempt.wordKey,
      attempt.mode,
      attempt.isCorrect,
      attempt.isFirstTry,
      attempt.wordOutcome,
      attempt.answer,
      attempt.responseMs,
      batch.localDate,
    ]);
    if (rows.length > 0) inserted.push(attempt);
  }
  return inserted;
}

/** The review card as JSON text; an absent card stays SQL NULL (not the JSON value null). */
function cardParam(card: unknown): string | null {
  return card === null || card === undefined ? null : JSON.stringify(card);
}

function progressParams(wordKey: string, progress: LearnerProgress): unknown[] {
  return [
    wordKey,
    ...PROGRESS_FIELDS.map((field) =>
      field === 'reviewCard' ? cardParam(progress.reviewCard) : progress[field],
    ),
  ];
}

/** Writes the new state of every locked word that got at least one inserted attempt. */
async function applyEffects(
  context: EffectContext,
  inserted: AttemptRecord[],
  words: Map<string, LockedWord>,
  client: PoolClient,
): Promise<void> {
  for (const [wordKey, word] of words) {
    const attempts = inserted.filter((attempt) => attempt.wordKey === wordKey);
    if (attempts.length === 0) continue;
    const next = applyAttempts(word.progress, attempts, context);
    await client.query(UPDATE_PROGRESS_SQL, progressParams(wordKey, next));
  }
}

function effectContext({ session }: SessionRecord, batch: AttemptBatch): EffectContext {
  return {
    kind: session.kind,
    bookId: session.book?.id ?? null,
    chapterId: session.chapter?.id ?? null,
    localDate: batch.localDate,
    now: new Date(),
  };
}

/**
 * POST /sessions/:id/attempts (SPEC 6.7), one transaction: create missing learner rows, lock
 * them in word_key order, insert the attempts idempotently and apply the effects of the
 * inserted ones. Completed sessions still take late attempts. Returns the state of every
 * distinct word of the batch, in batch order.
 */
export async function recordAttempts(
  sessionId: number,
  body: Record<string, unknown>,
): Promise<LearnerWordState[]> {
  const batch = parseAttemptBatch(body);
  return withTransaction(async (client) => {
    const record = await requireSessionRecord(sessionId, client);
    assertAttemptsFit(record, batch);
    const wordKeys = [...new Set(batch.attempts.map((attempt) => attempt.wordKey))];
    await ensureRows(record, wordKeys, client);
    const words = await lockWords(wordKeys, client);
    const inserted = await insertAttempts(sessionId, batch, words, client);
    await applyEffects(effectContext(record, batch), inserted, words, client);
    const states = await loadLearnerStates(wordKeys, client);
    return wordKeys.flatMap((key) => states.get(key) ?? []);
  });
}
