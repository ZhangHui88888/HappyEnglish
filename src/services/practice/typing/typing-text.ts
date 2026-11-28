/**
 * Texts of a typing run. Every source (word lists, listening sentences, the user's own words)
 * is reduced to characters a US keyboard types directly: accents are dropped, typographic
 * quotes, dashes and spaces become their plain forms, everything else non-ASCII is removed.
 */

/** Limits of typing texts. UI-only values, so they are not part of `PRACTICE_LIMITS`. */
export const TYPING_TEXT_LIMITS = {
  /** Characters of one normal-mode run; longer sources stop at a word or sentence boundary. */
  runLength: 1500,
  /** Characters of the custom-words box. */
  customLength: 5000,
  /** Longest entry that falls as one piece in the game; longer ones fall word by word. */
  gameWordLength: 20,
} as const;

export interface TypingText {
  text: string;
  /** The source was longer than `TYPING_TEXT_LIMITS.runLength`. */
  shortened: boolean;
}

const PUNCTUATION: ReadonlyArray<readonly [RegExp, string]> = [
  [/[\u2018\u2019\u201A\u201B\u2032]/g, "'"],
  [/[\u201C\u201D\u201E\u201F\u2033]/g, '"'],
  [/[\u2010-\u2015\u2212]/g, '-'],
  [/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' '],
];
const COMBINING_MARKS = /\p{M}/gu;
const NOT_TYPEABLE = /[^\x20-\x7E\s]/g;
const WORD_TOKEN = /[A-Za-z]+(?:['-][A-Za-z]+)*/g;
/** Listening sentences give game words of at least this length ("a", "of" are no fun). */
const MIN_SENTENCE_WORD = 3;
/** Long word-list entries split into words of at least this length. */
const MIN_ENTRY_WORD = 2;

/** Decomposes accents away and maps typographic punctuation to the keyboard's own. */
function foldCharacters(raw: string): string {
  let text = raw.normalize('NFKD').replace(COMBINING_MARKS, '');
  for (const [pattern, replacement] of PUNCTUATION) text = text.replace(pattern, replacement);
  return text;
}

/** `raw` as one line of US-keyboard characters: single spaces, no leading or trailing space. */
export function toTypeableText(raw: string): string {
  return foldCharacters(raw).replace(NOT_TYPEABLE, '').replace(/\s+/g, ' ').trim();
}

/**
 * What the learner typed, comparable with a typeable text: smart quotes and dashes inserted
 * by the keyboard count as the plain ones, a space stays a space, and every character that
 * cannot occur in the text becomes one replacement character (one wrong keystroke).
 */
export function normalizeTypedInput(input: string): string {
  return foldCharacters(input)
    .replace(/\s/g, ' ')
    .replace(/[^\x20-\x7E]/gu, '\uFFFD');
}

/** `text` cut to `limit` characters at the last space, or hard when it has none. */
function cutAtWord(text: string, limit: number): string {
  const cut = text.slice(0, limit);
  const space = cut.lastIndexOf(' ');
  return space > 0 ? cut.slice(0, space) : cut;
}

/**
 * Whole parts (words, entries or sentences) joined by single spaces until the next one would
 * pass `limit`; a first part that alone is too long is cut at a word boundary.
 */
export function typingTextOf(
  parts: readonly string[],
  limit: number = TYPING_TEXT_LIMITS.runLength,
): TypingText {
  let text = '';
  for (const part of parts.map(toTypeableText)) {
    if (part === '') continue;
    const next = text === '' ? part : `${text} ${part}`;
    if (next.length > limit) {
      return { text: text === '' ? cutAtWord(part, limit) : text, shortened: true };
    }
    text = next;
  }
  return { text, shortened: false };
}

/** Words in first-seen order without case-insensitive repeats. */
function uniqueWords(words: readonly string[]): string[] {
  const seen = new Set<string>();
  return words.filter((word) => {
    const key = word.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function wordTokens(text: string, minLength: number): string[] {
  return (text.match(WORD_TOKEN) ?? []).filter(
    (word) => word.length >= minLength && word.length <= TYPING_TEXT_LIMITS.gameWordLength,
  );
}

/** Game words of a word list: short entries (phrases too) fall whole, long ones word by word. */
export function gameWordsFromEntries(entries: readonly string[]): string[] {
  return uniqueWords(
    entries.map(toTypeableText).flatMap((entry) => {
      if (entry === '') return [];
      return entry.length <= TYPING_TEXT_LIMITS.gameWordLength
        ? [entry]
        : wordTokens(entry, MIN_ENTRY_WORD);
    }),
  );
}

/** Game words of sentences: their words of three letters or more. */
export function gameWordsFromSentences(sentences: readonly string[]): string[] {
  return uniqueWords(
    sentences.flatMap((sentence) => wordTokens(toTypeableText(sentence), MIN_SENTENCE_WORD)),
  );
}
