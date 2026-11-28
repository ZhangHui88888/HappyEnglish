/**
 * Word identity and word-level text helpers shared by the browser and the Bun server.
 * Pure module: no imports, no globals, safe to load from `server/**` by file path.
 */

const CURLY_APOSTROPHES = /[‘’]/g;
const SINGLE_SPEECH_WORD = /^[A-Za-z]+(?:['-][A-Za-z]+)*$/;
const REGEX_SYNTAX = /[.*+?^${}()|[\]\\]/g;
const ANY_APOSTROPHE = /['‘’]/g;
const STARTS_WITH_WORD_CHARACTER = /^[\p{L}\p{N}_]/u;
const ENDS_WITH_WORD_CHARACTER = /[\p{L}\p{N}_]$/u;

/**
 * Identity of a word across books and learner records: NFKC, lower-case, curly apostrophes
 * to `'`, whitespace runs collapsed to one space, trimmed. Identical to
 * `dictionary_entries.normalized_headword` for every dictionary headword.
 */
export function toWordKey(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(CURLY_APOSTROPHES, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** True for text the single-word pronunciation endpoint accepts (letters, inner `'` or `-`). */
export function isSingleSpeechWord(text: string): boolean {
  return SINGLE_SPEECH_WORD.test(text);
}

/**
 * Replaces every whole-word, case-insensitive occurrence of `match` in `sentence` with `___`.
 * `match` is taken literally (regex syntax is escaped); straight and curly apostrophes are
 * interchangeable and a whitespace run matches any whitespace run. An empty `match` changes
 * nothing.
 */
export function blankExample(sentence: string, match: string): string {
  const target = match.trim();
  if (!target) return sentence;
  const body = target
    .replace(REGEX_SYNTAX, '\\$&')
    .replace(ANY_APOSTROPHE, "['‘’]")
    .replace(/\s+/g, '\\s+');
  // A boundary is only required on a side where the match itself ends in a word character,
  // so "C++" or "(sic)" still match while "cat" never matches inside "category".
  const before = STARTS_WITH_WORD_CHARACTER.test(target) ? '(?<![\\p{L}\\p{N}_])' : '';
  const after = ENDS_WITH_WORD_CHARACTER.test(target) ? '(?![\\p{L}\\p{N}_])' : '';
  return sentence.replace(new RegExp(`${before}${body}${after}`, 'giu'), '___');
}
