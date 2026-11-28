import type {
  LearnerWordItem,
  LearnerWordState,
  PracticeWord,
  PracticeWordSource,
  WordSense,
} from '../../../src/models/practice';
import { loadLearnerStates } from '../learner/learner-state';
import { pickOptions, type OptionCandidate } from './word-options';
import {
  shortSense,
  toLearnerWordItem,
  toPracticeWord,
  toWordSource,
} from './word-payload-mappers';
import {
  queryBestExamples,
  queryBookPool,
  queryChapterSources,
  queryDictionaryPool,
  queryDictionaryRows,
  queryLearnerItems,
  querySourcesByKeys,
  type DictionaryRow,
  type PoolRow,
} from './word-payload-queries';

/** Seed of the option order when the caller gives none. */
const DEFAULT_OPTION_SEED = 'practice';
/** Candidates fetched from the book pool and from the dictionary pool when they are needed. */
const POOL_SIZE = 40;

interface OptionTarget {
  word: PracticeWord;
  sense: WordSense;
}

/** One chapter's words, in chapter order. */
export async function loadChapterWordSources(chapterId: number): Promise<PracticeWordSource[]> {
  return (await queryChapterSources(chapterId)).map(toWordSource);
}

/**
 * Words by key, input order kept. Each field comes from the learner record, else the newest book
 * item, else the dictionary (`normalized_headword`); an unknown key gives the bare key.
 */
export async function loadWordSourcesByKeys(wordKeys: string[]): Promise<PracticeWordSource[]> {
  if (wordKeys.length === 0) return [];
  return (await querySourcesByKeys(wordKeys)).map(toWordSource);
}

function stateOf(states: ReadonlyMap<string, LearnerWordState>, wordKey: string): LearnerWordState {
  const state = states.get(wordKey);
  // loadLearnerStates gives every requested key a state (a zero state for unseen words).
  if (!state) throw new Error(`缺少单词 ${wordKey} 的学习状态`);
  return state;
}

async function loadEntries(
  sources: readonly PracticeWordSource[],
): Promise<(source: PracticeWordSource) => DictionaryRow | undefined> {
  const ids = sources.flatMap((source) => (source.entryId === undefined ? [] : [source.entryId]));
  const keys = sources.flatMap((source) => (source.entryId === undefined ? [source.wordKey] : []));
  const rows = await queryDictionaryRows(ids, keys);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const byKey = new Map(rows.map((row) => [row.normalized_headword, row]));
  return (source) =>
    source.entryId === undefined ? byKey.get(source.wordKey) : byId.get(source.entryId);
}

function toCandidates(rows: readonly PoolRow[]): OptionCandidate[] {
  return rows.flatMap((row) => {
    const sense = shortSense(row.definition);
    return sense ? [{ wordKey: row.word_key, sense }] : [];
  });
}

/** Gives each target its options from the pools; returns the targets that still have none. */
function assignOptions(
  targets: readonly OptionTarget[],
  pools: readonly (readonly OptionCandidate[])[],
  seed: string,
): OptionTarget[] {
  return targets.filter(({ word, sense }) => {
    const options = pickOptions({ wordKey: word.wordKey, sense }, pools, seed);
    if (options) word.options = options;
    return !options;
  });
}

/**
 * Choice options (SPEC 6.4): distractors from the other words of the session, then from the book,
 * then from random exam-tagged dictionary entries. The two later pools are only queried when the
 * earlier ones leave a word without four options.
 */
async function attachOptions(
  words: readonly PracticeWord[],
  options: { optionPoolBookId?: number; optionSeed?: string },
): Promise<void> {
  const seed = options.optionSeed ?? DEFAULT_OPTION_SEED;
  const targets = words.flatMap((word) =>
    word.shortDefinition ? [{ word, sense: word.shortDefinition }] : [],
  );
  const pools: OptionCandidate[][] = [
    targets.map(({ word, sense }) => ({ wordKey: word.wordKey, sense })),
  ];
  const excluded = words.map((word) => word.wordKey);
  let pending = assignOptions(targets, pools, seed);
  if (pending.length > 0 && options.optionPoolBookId !== undefined) {
    pools.push(
      toCandidates(await queryBookPool(options.optionPoolBookId, excluded, seed, POOL_SIZE)),
    );
    pending = assignOptions(pending, pools, seed);
  }
  if (pending.length > 0) {
    pools.push(toCandidates(await queryDictionaryPool(excluded, seed, POOL_SIZE)));
    assignOptions(pending, pools, seed);
  }
}

/**
 * Complete practice words (SPEC 6.4 / 6.5): dictionary fields, the custom meaning when there is
 * one, syllables, the best stored example, the learner state and, with `withOptions`, four
 * shuffled choice options in a deterministic order (`optionSeed`).
 */
export async function buildPracticeWords(
  sources: PracticeWordSource[],
  options: { withOptions: boolean; optionPoolBookId?: number; optionSeed?: string },
): Promise<PracticeWord[]> {
  if (sources.length === 0) return [];
  const keys = sources.map((source) => source.wordKey);
  const [entryOf, examples, states] = await Promise.all([
    loadEntries(sources),
    queryBestExamples(keys),
    loadLearnerStates(keys),
  ]);
  const words = sources.map((source) =>
    toPracticeWord(
      source,
      entryOf(source),
      examples.get(source.wordKey),
      stateOf(states, source.wordKey),
    ),
  );
  if (options.withOptions) await attachOptions(words, options);
  return words;
}

/** Mistake-book, saved-word and mastery list items, input order kept. */
export async function buildLearnerWordItems(wordKeys: string[]): Promise<LearnerWordItem[]> {
  if (wordKeys.length === 0) return [];
  const [rows, states] = await Promise.all([
    queryLearnerItems(wordKeys),
    loadLearnerStates(wordKeys),
  ]);
  return rows.map((row) => toLearnerWordItem(row, stateOf(states, row.word_key)));
}
