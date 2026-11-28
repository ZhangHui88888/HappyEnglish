/**
 * Word-level comparison of a dictated sentence with its reference, shared by the browser and the
 * Bun server. Pure module with type-only imports; it never produces UI text.
 *
 * Tokens are `[A-Za-z]+(?:'[A-Za-z]+)*` or a number `\d+(?:[.,]\d+)*` with an optional ordinal,
 * decade or clock suffix (`4th`, `1990s`, `7pm`) after normalisation (NFKD without combining
 * marks, so `café` reads `cafe` and full-width letters read as ASCII; curly apostrophes become
 * `'`; `7 p.m.` / `7 PM` read `7pm`); hyphens and every other character separate tokens.
 * Comparison is lower-case. Names of the material (a possessive `'s` included), numbers and the
 * abbreviations Mr / Mrs / Ms / Dr / Prof / St / vs / etc are "given": always shown as `given` and
 * never counted in `total`.
 */
import type { DiffToken, SentenceDiff } from 'src/models/practice-listening';

const COMBINING_MARKS = /\p{M}/gu;
const CURLY_APOSTROPHES = /[‘’ʼ]/g;
/** "7 p.m.", "7 PM", "7pm" → "7pm" (the last dot stays: it may end the sentence). */
const CLOCK_SUFFIX = /(\d)\s*([AaPp])\.?\s*[Mm](?![A-Za-z])/g;
const TOKEN =
  /[A-Za-z]+(?:'[A-Za-z]+)*|\d+(?:[.,]\d+)*(?:(?:[sS][tT]|[nN][dD]|[rR][dD]|[tT][hH]|[aApP][mM]|[sS])(?![A-Za-z]))?/g;
const NUMBER = /^\d/;
const POSSESSIVE = /'s$/;
const STARTS_UPPER_CASE = /^[A-Z]/;
/** `I` and its contractions are capitalised everywhere but are never names. */
const PRONOUN_I = /^i(?:'[a-z]+)?$/;
const QUOTES_AND_SPACES = /["'“”‘’«»()[\]\s]/g;
const SENTENCE_END = /[.!?。]$/;
const GIVEN_ABBREVIATIONS = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'vs', 'etc']);
/** A capitalised word right after one of these is not sentence-initial ("Mr. Smith"). */
const TITLE_ABBREVIATIONS = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'st']);
/** Resolution of the spelling-similarity bonus of an unequal pair (0 … SIMILARITY_STEPS - 1). */
const SIMILARITY_STEPS = 100;

interface Token {
  text: string;
  start: number;
}

interface ReferenceToken {
  text: string;
  key: string;
  given: boolean;
}

interface InputToken {
  text: string;
  key: string;
}

type PairScore = (reference: ReferenceToken, word: InputToken) => number;

interface ScoreTable {
  get(row: number, column: number): number;
  set(row: number, column: number, value: number): void;
}

function normalizeText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .replace(CURLY_APOSTROPHES, "'")
    .replace(
      CLOCK_SUFFIX,
      (_match, digit: string, letter: string) => `${digit}${letter.toLowerCase()}m`,
    );
}

function tokenize(normalized: string): Token[] {
  return Array.from(normalized.matchAll(TOKEN), (match) => ({
    text: match[0],
    start: match.index,
  }));
}

/** Word and number tokens of a text, in order, with their original case. */
export function sentenceTokens(text: string): string[] {
  return tokenize(normalizeText(text)).map((token) => token.text);
}

/**
 * A token starts a sentence when it is the first one, or when only quotes, brackets and spaces
 * stand between it and sentence-ending punctuation — except right after a title ("Mr. Smith").
 */
function isSentenceInitial(text: string, tokens: Token[], index: number): boolean {
  const token = tokens[index];
  const previous = tokens[index - 1];
  if (!token || !previous) return true;
  if (TITLE_ABBREVIATIONS.has(previous.text.toLowerCase())) return false;
  const between = text.slice(previous.start + previous.text.length, token.start);
  return SENTENCE_END.test(between.replace(QUOTES_AND_SPACES, ''));
}

/** The key a name is known by: lower case, without a possessive `'s` ("Chen's" → "chen"). */
export function nameKey(token: string): string {
  return token.toLowerCase().replace(POSSESSIVE, '');
}

/** Single letters ("D" of "36D", initials) are never names. */
function canBeName(key: string): boolean {
  return key.length > 1 && !PRONOUN_I.test(key) && !GIVEN_ABBREVIATIONS.has(key);
}

/**
 * Lower-cased names of a material: word tokens whose every occurrence starts upper-case and that
 * occur at least once in a position that is not sentence-initial, known without a possessive
 * `'s`. Never a single letter, never `I` (or `I'm`, `I'll`…), never one of the given
 * abbreviations (they are given anyway).
 */
export function materialNames(sentences: string[]): Set<string> {
  const alwaysCapitalized = new Map<string, boolean>();
  const seenInside = new Set<string>();
  for (const sentence of sentences) {
    const text = normalizeText(sentence);
    const tokens = tokenize(text);
    tokens.forEach((token, index) => {
      if (NUMBER.test(token.text)) return;
      const key = nameKey(token.text);
      const capitalized = STARTS_UPPER_CASE.test(token.text);
      alwaysCapitalized.set(key, (alwaysCapitalized.get(key) ?? true) && capitalized);
      if (!isSentenceInitial(text, tokens, index)) seenInside.add(key);
    });
  }
  const names = [...alwaysCapitalized]
    .filter(([key, capitalized]) => capitalized && seenInside.has(key) && canBeName(key))
    .map(([key]) => key);
  return new Set(names);
}

function editDistance(left: string, right: string): number {
  let previous = Array.from({ length: right.length + 1 }, (_, column) => column);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= right.length; column += 1) {
      const replace = (previous[column - 1] ?? 0) + (left[row - 1] === right[column - 1] ? 0 : 1);
      const remove = (previous[column] ?? 0) + 1;
      const insert = (current[column - 1] ?? 0) + 1;
      current.push(Math.min(replace, remove, insert));
    }
    previous = current;
  }
  return previous[right.length] ?? 0;
}

function similarity(left: string, right: string): number {
  return 1 - editDistance(left, right) / Math.max(left.length, right.length, 1);
}

/**
 * Score of aligning a reference token with a typed one. The weights are lexicographic: one exact
 * match of a counted token outweighs any number of given matches, one given match outweighs any
 * number of unequal pairs, one more unequal pair outweighs any similarity bonus. So a gap pairs
 * as many words as it can (a substitution reads better than a missing plus an extra word), and
 * among those pairings it takes the most similar spellings.
 */
function pairScorer(referenceCount: number, inputCount: number): PairScore {
  const maxPairs = Math.min(referenceCount, inputCount) + 1;
  const pairWeight = SIMILARITY_STEPS * maxPairs;
  const givenWeight = pairWeight * maxPairs;
  const matchWeight = givenWeight * (referenceCount + 1);
  return (reference, word) => {
    if (reference.key !== word.key) {
      return pairWeight + Math.floor(similarity(reference.key, word.key) * (SIMILARITY_STEPS - 1));
    }
    return reference.given ? givenWeight : matchWeight;
  };
}

function createTable(rows: number, columns: number): ScoreTable {
  const cells = new Float64Array(rows * columns);
  return {
    get: (row, column) => cells[row * columns + column] ?? 0,
    set: (row, column, value) => {
      cells[row * columns + column] = value;
    },
  };
}

function fillTable(reference: ReferenceToken[], input: InputToken[], score: PairScore): ScoreTable {
  const table = createTable(reference.length + 1, input.length + 1);
  reference.forEach((referenceToken, index) => {
    const row = index + 1;
    input.forEach((word, wordIndex) => {
      const column = wordIndex + 1;
      const paired = table.get(row - 1, column - 1) + score(referenceToken, word);
      table.set(
        row,
        column,
        Math.max(table.get(row - 1, column), table.get(row, column - 1), paired),
      );
    });
  });
  return table;
}

function pairedToken(reference: ReferenceToken, word: InputToken): DiffToken {
  if (reference.given) return { text: reference.text, status: 'given' };
  if (reference.key === word.key) return { text: reference.text, status: 'match' };
  return { text: word.text, status: 'wrong', expected: reference.text };
}

function unpairedReference(reference: ReferenceToken): DiffToken {
  return { text: reference.text, status: reference.given ? 'given' : 'missing' };
}

/**
 * Walks the table back from the end. On ties it prefers skipping a reference token, then a typed
 * one, then pairing — which pairs the earliest words of a gap (the reading order of the sentence).
 * A cell that equals neither neighbour came from the diagonal.
 */
function traceBack(
  reference: ReferenceToken[],
  input: InputToken[],
  table: ScoreTable,
): DiffToken[] {
  const tokens: DiffToken[] = [];
  let row = reference.length;
  let column = input.length;
  while (row > 0 || column > 0) {
    const referenceToken = reference[row - 1];
    const word = input[column - 1];
    const value = table.get(row, column);
    if (referenceToken && (!word || value === table.get(row - 1, column))) {
      tokens.push(unpairedReference(referenceToken));
      row -= 1;
    } else if (word && (!referenceToken || value === table.get(row, column - 1))) {
      tokens.push({ text: word.text, status: 'extra' });
      column -= 1;
    } else if (referenceToken && word) {
      tokens.push(pairedToken(referenceToken, word));
      row -= 1;
      column -= 1;
    }
  }
  return tokens.reverse();
}

function isGiven(key: string, names: ReadonlySet<string>): boolean {
  return NUMBER.test(key) || GIVEN_ABBREVIATIONS.has(key) || names.has(nameKey(key));
}

/**
 * Compares a typed sentence with its reference: an alignment that maximises the matched counted
 * tokens (an LCS over lower-cased tokens), then the matched given tokens. Typed words left in a
 * gap pair with the reference words around them as `wrong`; a typed word paired with a given
 * token is absorbed by it. `accuracy` = matched / total, and 1 when nothing is counted.
 */
export function diffSentence(
  reference: string,
  input: string,
  names: ReadonlySet<string> = new Set<string>(),
): SentenceDiff {
  const referenceTokens = sentenceTokens(reference).map((text) => {
    const key = text.toLowerCase();
    return { text, key, given: isGiven(key, names) };
  });
  const inputTokens = sentenceTokens(input).map((text) => ({ text, key: text.toLowerCase() }));
  const score = pairScorer(referenceTokens.length, inputTokens.length);
  const table = fillTable(referenceTokens, inputTokens, score);
  const tokens = traceBack(referenceTokens, inputTokens, table);
  const total = referenceTokens.filter((token) => !token.given).length;
  const matched = tokens.filter((token) => token.status === 'match').length;
  return { tokens, matched, total, accuracy: total === 0 ? 1 : matched / total };
}
