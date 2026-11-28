/**
 * English words for numbers, ordinals, digits and letters, written so that the speech endpoint
 * reads them the way listening tests do (British "and" after hundreds, "double" for repeats).
 */
import type { DictionaryAccent } from 'src/models/learning';

const SMALL = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const IRREGULAR_ORDINALS: Readonly<Record<string, string>> = {
  one: 'first',
  two: 'second',
  three: 'third',
  five: 'fifth',
  eight: 'eighth',
  nine: 'ninth',
  twelve: 'twelfth',
};
const ORDINAL_SUFFIXES = ['th', 'st', 'nd', 'rd'];

const wordAt = (list: readonly string[], index: number): string => list[index] ?? '';

function belowHundred(n: number): string {
  if (n < 20) return wordAt(SMALL, n);
  const ones = n % 10;
  const tens = wordAt(TENS, Math.floor(n / 10));
  return ones === 0 ? tens : `${tens}-${wordAt(SMALL, ones)}`;
}

function belowThousand(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds === 0) return belowHundred(rest);
  const head = `${wordAt(SMALL, hundreds)} hundred`;
  return rest === 0 ? head : `${head} and ${belowHundred(rest)}`;
}

/** Whole number 0 – 999 999 in words: 1250 → "one thousand two hundred and fifty". */
export function cardinalWords(n: number): string {
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  if (thousands === 0) return belowThousand(rest);
  const head = `${belowThousand(thousands)} thousand`;
  if (rest === 0) return head;
  return rest < 100 ? `${head} and ${belowHundred(rest)}` : `${head} ${belowThousand(rest)}`;
}

/** 3 → "third", 21 → "twenty-first", 30 → "thirtieth". */
export function ordinalWords(n: number): string {
  const words = cardinalWords(n);
  const match = /^(.*?)([a-z]+)$/.exec(words);
  const head = match?.[1] ?? '';
  const last = match?.[2] ?? words;
  const ordinal =
    IRREGULAR_ORDINALS[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`);
  return `${head}${ordinal}`;
}

/** 1 → "1st", 12 → "12th", 23 → "23rd". */
export function ordinalNumber(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : (ORDINAL_SUFFIXES[n % 10] ?? 'th')}`;
}

/** The word for 0 before a decimal point: British "nought", American "zero". */
export function zeroWord(accent: DictionaryAccent): string {
  return accent === 'en-GB' ? 'nought' : 'zero';
}

/** One digit character as a word; `zero` says how 0 is read ("oh" in phone numbers). */
export function digitWord(digit: string, zero = 'zero'): string {
  return digit === '0' ? zero : wordAt(SMALL, Number(digit));
}

/** A letter as it is spelled aloud: the capital itself, except Z ("zed" / "zee"). */
export function letterName(letter: string, accent: DictionaryAccent): string {
  const upper = letter.toUpperCase();
  if (upper !== 'Z') return upper;
  return accent === 'en-GB' ? 'zed' : 'zee';
}

/** A run of one repeated character in speech: "eight", "double eight", "triple seven". */
function spokenRun(word: string, length: number): string[] {
  const parts: string[] = [];
  let left = length;
  while (left >= 4) {
    parts.push(`double ${word}`);
    left -= 2;
  }
  if (left === 3) parts.push(`triple ${word}`);
  else if (left === 2) parts.push(`double ${word}`);
  else parts.push(word);
  return parts;
}

/**
 * Reads `text` character by character, saying repeated neighbours with "double" / "triple":
 * ("4588", digitWord) → "four, five, double eight" (parts joined with `separator`).
 */
export function spellOut(text: string, say: (char: string) => string, separator = ', '): string {
  const runs = text.match(/(.)\1*/gu) ?? [];
  return runs.flatMap((run) => spokenRun(say(run.charAt(0)), run.length)).join(separator);
}
