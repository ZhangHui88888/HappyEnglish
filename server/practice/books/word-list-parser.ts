import type { WordBookChapterInput } from '../../../src/models/practice';
import { toWordKey } from '../../../src/shared/practice-words';

/**
 * Parser of pasted word lists (SPEC 6.2). Pure: one line gives one word and the meaning written
 * next to it; a block gives the words of one or more chapters.
 */

/** A listed word with the meaning written next to it, if any. */
export interface ParsedEntry {
  wordKey: string;
  headword: string;
  meaning?: string;
}

export interface ParsedBlock {
  title?: string;
  entries: ParsedEntry[];
}

export interface ParsedWordList {
  blocks: ParsedBlock[];
  /** Distinct words of the whole list. */
  entryCount: number;
  /** Words dropped because the same word was listed earlier (the first one wins). */
  duplicates: number;
  /** At most 50 lines that do not start with a valid word. */
  invalidLines: string[];
}

export type ParsedLine = { headword: string; meaning: string } | 'blank' | 'invalid';

const SAMPLE_LIMIT = 50;
const SAMPLE_LENGTH = 200;
const LINE_BREAK = /\r\n|\r|\n/;
const CURLY_APOSTROPHES = /[‘’]/g;
/**
 * List numbering and bullets before the word: symbols and spaces, circled numbers ("①"), digits
 * followed by a separator ("1.", "(2)", "3、", "4 "), Chinese numbering ("一、"). Digits glued to
 * letters ("3D") are left alone, so such a line is reported instead of losing its digits.
 */
const LEADING_MARKERS =
  /^(?:[^\p{L}\p{N}]|\p{No}|\p{Nd}+(?=[\s.)\]、:：．）]|$)|[〇一二三四五六七八九十百千]+[、.．)）:：])+/u;
/**
 * `/…/` after a space (or at the start) and `[…]`. "n./v." or "放弃/抛弃" never qualify, because
 * there the slash follows a non-space character.
 */
const BRACKETED = /(^|\s)\/([^/\n]*)\/|\[([^\]\n]*)\]/g;
/** The meaning starts at the first CJK character, CJK punctuation or full-width punctuation. */
const MEANING_START =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3001-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]/u;
const OPENING_BRACKETS = new Set(['(', '[', '{', '<']);
const POS_TOKEN = '(?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|a)\\.';
/** Part-of-speech tokens closing the word part ("abandon vt.", "record n./v."). */
const TRAILING_POS = new RegExp(`(?:^|\\s)((?:${POS_TOKEN}[\\s/&,]*)+)$`, 'i');
/** A bracketed group listing only parts of speech is not a phonetic. */
const POS_ONLY = new RegExp(`^\\s*(?:${POS_TOKEN}[\\s/&,]*)+$`, 'i');
const TRAILING_SEPARATORS = /[\s:=|,;\-–—]+$/u;
const LEADING_SEPARATORS = /^[\s:=|,;\-–—]+/u;
const WORD_PATTERN = /^[A-Za-z][A-Za-z0-9' .-]{0,63}$/;

function dropPhonetic(
  group: string,
  lead: string | undefined,
  slashed: string | undefined,
  bracketed: string | undefined,
): string {
  const content = slashed ?? bracketed ?? '';
  if (MEANING_START.test(content) || POS_ONLY.test(content)) return group;
  return `${lead ?? ''} `;
}

/**
 * TAB: left = word, right = meaning; otherwise the meaning starts at the first CJK character, or
 * at the opening brackets right before it ("ice cream [化] 冰淇淋", "apple (苹果)").
 */
function splitLine(text: string): [string, string] {
  const tab = text.indexOf('\t');
  if (tab >= 0) return [text.slice(0, tab), text.slice(tab + 1)];
  let start = text.search(MEANING_START);
  if (start < 0) return [text, ''];
  while (start > 0 && OPENING_BRACKETS.has(text.charAt(start - 1))) start -= 1;
  return [text.slice(0, start), text.slice(start)];
}

function stripTrailingSeparators(text: string): string {
  return text.replace(TRAILING_SEPARATORS, '');
}

/** Moves trailing part-of-speech tokens of the word part to the meaning. */
function splitTrailingPos(wordPart: string): [string, string] {
  const match = TRAILING_POS.exec(wordPart);
  if (!match) return [wordPart, ''];
  return [wordPart.slice(0, match.index), (match[1] ?? '').trim()];
}

/** One line of a pasted list: a word and its meaning, a blank line, or an invalid line. */
export function parseWordLine(line: string): ParsedLine {
  const text = line.replace(CURLY_APOSTROPHES, "'").trim();
  if (!text) return 'blank';
  const cleaned = text.replace(LEADING_MARKERS, '').replace(BRACKETED, dropPhonetic);
  const [left, right] = splitLine(cleaned);
  const [word, pos] = splitTrailingPos(stripTrailingSeparators(left.normalize('NFKC')));
  const headword = stripTrailingSeparators(word).replace(/\s+/g, ' ');
  if (!WORD_PATTERN.test(headword)) return 'invalid';
  const rest = right.replace(/\t/g, ' ').replace(LEADING_SEPARATORS, '').trim();
  return { headword, meaning: [pos, rest].filter(Boolean).join(' ') };
}

function addSample(samples: string[], text: string): void {
  if (samples.length < SAMPLE_LIMIT) samples.push(text.trim().slice(0, SAMPLE_LENGTH));
}

function parseBlock(
  block: WordBookChapterInput,
  seen: Set<string>,
  list: ParsedWordList,
): ParsedBlock {
  const entries: ParsedEntry[] = [];
  for (const line of block.text.split(LINE_BREAK)) {
    const parsed = parseWordLine(line);
    if (parsed === 'blank') continue;
    if (parsed === 'invalid') {
      addSample(list.invalidLines, line);
      continue;
    }
    const wordKey = toWordKey(parsed.headword);
    if (seen.has(wordKey)) {
      list.duplicates += 1;
      continue;
    }
    seen.add(wordKey);
    const meaning = parsed.meaning ? { meaning: parsed.meaning } : {};
    entries.push({ wordKey, headword: parsed.headword, ...meaning });
  }
  return { ...(block.title ? { title: block.title } : {}), entries };
}

/** Parses every block; a word listed twice in the book is kept once (where it first appears). */
export function parseWordList(blocks: readonly WordBookChapterInput[]): ParsedWordList {
  const list: ParsedWordList = { blocks: [], entryCount: 0, duplicates: 0, invalidLines: [] };
  const seen = new Set<string>();
  for (const block of blocks) list.blocks.push(parseBlock(block, seen, list));
  list.entryCount = seen.size;
  return list;
}
