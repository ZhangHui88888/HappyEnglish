import type { AnsweredStep, PracticeSession } from '../../../src/models/practice';
import { getPool } from '../../database';
import { dueOn } from './session-plans';

/** `meta` key of the words a word session marked known (`KNOWN_WORDS_META` in word-session-core.ts). */
const KNOWN_WORDS_META = 'knownWordKeys';

const STILL_DUE_SQL = `SELECT word_key FROM learner_words
 WHERE word_key = ANY($1::text[]) AND ${dueOn('$2')}`;

/** What the session's meta lists as marked known (entries that are not word keys never match). */
function listedAsKnown(meta: Record<string, unknown>): unknown[] {
  const listed = meta[KNOWN_WORDS_META];
  return Array.isArray(listed) ? listed : [];
}

/**
 * The stored words a review session may still show when it is opened again, in stored order:
 * the words still due on the session's day, plus the ones it already dealt with (answered in it,
 * or marked known in it — the client leaves those out of the run itself). A word reviewed in
 * another session since, mastered, or taken out of review is no longer due and drops out, so an
 * old review session never reviews it a second time (which would reschedule it early and use up
 * today's review limit).
 */
export async function reviewableWordKeys(
  session: PracticeSession,
  wordKeys: string[],
  answered: readonly AnsweredStep[],
): Promise<string[]> {
  const { rows } = await getPool().query<{ word_key: string }>(STILL_DUE_SQL, [
    wordKeys,
    session.localDate,
  ]);
  const keep = new Set<unknown>([
    ...rows.map((row) => row.word_key),
    ...answered.map((step) => step.wordKey),
    ...listedAsKnown(session.meta),
  ]);
  return wordKeys.filter((key) => keep.has(key));
}
