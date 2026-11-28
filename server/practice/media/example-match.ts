/**
 * Pure helpers that tie a word to the sentence of an example (SPEC 6.5): the PostgreSQL pattern
 * the harvest searches with, and the JavaScript search used when an example arrives without
 * `match`. Both look for whole words, case-insensitively, among the headword and its inflections.
 */

const REGEX_SYNTAX = /[.*+?^${}()|[\]\\]/g;
const APOSTROPHES = /['‘’]/g;
const WORD_CHARACTER = '[\\p{L}\\p{N}_]';
const FIRST_IS_WORD_CHARACTER = /^[\p{L}\p{N}_]/u;
const LAST_IS_WORD_CHARACTER = /[\p{L}\p{N}_]$/u;

/** Regex syntax escaped so the text is matched literally (the escaping of SPEC 6.5). */
export function escapeRegexLiteral(text: string): string {
  return text.replace(REGEX_SYNTAX, '\\$&');
}

/** Trimmed, non-empty spellings, each once ignoring case, longest first (ties alphabetical). */
export function wordVariants(spellings: readonly string[]): string[] {
  const byKey = new Map<string, string>();
  for (const spelling of spellings) {
    const text = spelling.trim();
    const key = text.toLowerCase();
    if (text && !byKey.has(key)) byKey.set(key, text);
  }
  return [...byKey.values()].sort(
    (left, right) => right.length - left.length || left.localeCompare(right),
  );
}

/**
 * `\m(?:a|b)\M` for `~*` and `regexp_match(…, 'i')`: `\m` / `\M` are PostgreSQL's word
 * boundaries and the group does not capture, so `regexp_match(…)[1]` is the whole hit.
 */
export function harvestPattern(variants: readonly string[]): string {
  return `\\m(?:${variants.map(escapeRegexLiteral).join('|')})\\M`;
}

/** One alternative of the JS search: boundaries only on a side that is a word character. */
function wholeWordAlternative(variant: string): string {
  const literal = escapeRegexLiteral(variant).replace(APOSTROPHES, "['‘’]");
  const start = FIRST_IS_WORD_CHARACTER.test(variant) ? `(?<!${WORD_CHARACTER})` : '';
  const end = LAST_IS_WORD_CHARACTER.test(variant) ? `(?!${WORD_CHARACTER})` : '';
  return `${start}${literal}${end}`;
}

/**
 * The first whole-word, case-insensitive occurrence of any variant in `sentence`, exactly as it
 * is written there (straight and curly apostrophes are interchangeable); undefined when none.
 */
export function findWholeWordMatch(
  sentence: string,
  variants: readonly string[],
): string | undefined {
  const alternatives = wordVariants(variants).map(wholeWordAlternative);
  if (alternatives.length === 0) return undefined;
  return new RegExp(alternatives.join('|'), 'iu').exec(sentence)?.[0];
}
