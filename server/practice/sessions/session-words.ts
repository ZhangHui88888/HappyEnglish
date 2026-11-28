import type {
  PracticeWord,
  PracticeWordSource,
  WordSessionMode,
} from '../../../src/models/practice';
import {
  buildPracticeWords,
  loadChapterWordSources,
  loadWordSourcesByKeys,
} from '../books/word-payload';

/** Modes with a choice step: their words need four options. */
const CHOICE_MODES: ReadonlySet<string> = new Set<WordSessionMode>([
  'smart',
  'listen_choice',
  'read_choice',
]);

interface WordBuildContext {
  sessionId: number;
  mode: string;
  /** The session's book: its other words are the second distractor pool. */
  bookId?: number;
}

/**
 * Whether a word can take part in a session of `mode` (SPEC 6.4): recall needs a definition,
 * the two choice modes need options; smart keeps every word (dictation only when it has none).
 */
export function canPractise(word: PracticeWord, mode: string): boolean {
  if (mode === 'recall') return word.definition !== '';
  if (mode === 'listen_choice' || mode === 'read_choice') return (word.options?.length ?? 0) > 0;
  return true;
}

/** The practice words of `sources`, in source order; options are seeded with the session id. */
export async function buildSessionWords(
  sources: PracticeWordSource[],
  context: WordBuildContext,
): Promise<PracticeWord[]> {
  const words = await buildPracticeWords(sources, {
    withOptions: CHOICE_MODES.has(context.mode),
    ...(context.bookId === undefined ? {} : { optionPoolBookId: context.bookId }),
    optionSeed: String(context.sessionId),
  });
  const byKey = new Map(words.map((word) => [word.wordKey, word]));
  return sources.flatMap((source) => byKey.get(source.wordKey) ?? []);
}

/**
 * Sources for stored word keys, in key order: the session's chapter first (its own meanings),
 * then any other record of the word; a word nobody knows any more keeps its bare key.
 */
export async function sourcesForKeys(
  wordKeys: string[],
  chapterId?: number,
): Promise<PracticeWordSource[]> {
  const known = new Map<string, PracticeWordSource>();
  const fromChapter = chapterId === undefined ? [] : await loadChapterWordSources(chapterId);
  for (const source of fromChapter) known.set(source.wordKey, source);
  const rest = wordKeys.filter((key) => !known.has(key));
  const fromElsewhere = rest.length === 0 ? [] : await loadWordSourcesByKeys(rest);
  for (const source of fromElsewhere) known.set(source.wordKey, source);
  return wordKeys.map((key) => known.get(key) ?? { wordKey: key, headword: key });
}

/** A shuffled copy (Fisher–Yates). */
export function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other] as T, copy[index] as T];
  }
  return copy;
}
