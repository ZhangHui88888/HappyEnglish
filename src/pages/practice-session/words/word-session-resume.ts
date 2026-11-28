/**
 * What a word session keeps in its `meta` beyond the recorded answers, and the engine of a
 * loaded session rebuilt from both (SPEC 6.9): the words marked known (`knownWordKeys`), marks
 * whose mastery had not been sent yet when the page went away (`pendingKnownWordKeys`) and the
 * words left without an attempt (`skippedWordKeys`). A session completed earlier is rebuilt
 * complete, so it opens on its summary instead of asking its words again.
 */
import type { WordSessionState } from 'src/models/practice';
import { createWordSessionEngine } from 'src/services/practice/sessions/word-session-engine';
import {
  markKnown,
  markSkipped,
  skipRemaining,
} from 'src/services/practice/sessions/word-session-flow';
import type {
  WordSessionEngine,
  WordSessionSettings,
  WordSessionUpdate,
} from 'src/services/practice/sessions/word-session-types';

/** Words marked known during the session whose mastery was sent. */
export const KNOWN_WORDS_META = 'knownWordKeys';
/** Words marked known whose mastery was still to be sent when the page went away. */
export const PENDING_KNOWN_META = 'pendingKnownWordKeys';
/** Words left without an attempt (continuous dictation without an answer, audio failure). */
export const SKIPPED_WORDS_META = 'skippedWordKeys';

/** The word keys `meta[key]` lists. */
export function metaWordKeys(meta: Record<string, unknown>, key: string): string[] {
  const value = meta[key];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

type TakeOut = (engine: WordSessionEngine, wordKey: string) => WordSessionUpdate;

const takeAllOut = (engine: WordSessionEngine, wordKeys: string[], command: TakeOut) =>
  wordKeys.reduce((current, wordKey) => command(current, wordKey).engine, engine);

/** The engine of a loaded session: its recorded answers, then the words its meta took out. */
export function resumedEngine(
  state: WordSessionState,
  settings: WordSessionSettings,
): WordSessionEngine {
  const { meta, isCompleted } = state.session;
  const known = [
    ...metaWordKeys(meta, KNOWN_WORDS_META),
    ...metaWordKeys(meta, PENDING_KNOWN_META),
  ];
  const engine = takeAllOut(
    takeAllOut(createWordSessionEngine(state, settings), known, markKnown),
    metaWordKeys(meta, SKIPPED_WORDS_META),
    markSkipped,
  );
  return isCompleted ? skipRemaining(engine) : engine;
}
