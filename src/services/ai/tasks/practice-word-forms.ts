import { toWordKey } from 'src/shared/practice-words';

/**
 * Word helpers of the practice AI tasks: does a generated sentence use a target word (the word
 * itself or a regular inflection: -s / -es / -ies / -ves, -ed / -d / -ied, -ing, doubled final
 * consonant), and how many words does a text have. Irregular forms (went, children) and
 * derived words (teacher) are deliberately not recognised; the prompts ask the model to keep
 * the target words as given.
 */

const ALPHABETIC = /^[a-z]+$/;
const CONSONANT_Y = /[^aeiou]y$/;
const SIBILANT_END = /(?:s|x|z|ch|sh)$/;
/** Consonant–vowel–consonant ending; the last letter may double (stop → stopped). */
const DOUBLING_END = /[^aeiou][aeiou]([b-df-hj-np-tvz])$/;
/** A final e that is dropped before -ing (make → making, but see → seeing). */
const SILENT_E = /[^eoy]e$/;
const REGEX_SYNTAX = /[.*+?^${}()|[\]\\]/g;
const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const PAST_AND_ING = ['ed', 'ing'];

function pluralForms(word: string): string[] {
  if (CONSONANT_Y.test(word)) return [`${word.slice(0, -1)}ies`];
  if (SIBILANT_END.test(word)) return [`${word}es`];
  if (word.endsWith('o')) return [`${word}s`, `${word}es`];
  if (word.endsWith('fe')) return [`${word}s`, `${word.slice(0, -2)}ves`];
  if (word.endsWith('f')) return [`${word}s`, `${word.slice(0, -1)}ves`];
  return [`${word}s`];
}

/** Stems that take -ed / -ing: the word, its doubled last consonant, panic → panick. */
function suffixStems(word: string): string[] {
  const doubled = DOUBLING_END.exec(word)?.[1];
  const stems = [word];
  if (doubled) stems.push(`${word}${doubled}`);
  if (word.endsWith('c')) stems.push(`${word}k`);
  return stems;
}

function pastAndIngForms(word: string): string[] {
  if (CONSONANT_Y.test(word)) return [`${word.slice(0, -1)}ied`, `${word}ing`];
  if (word.endsWith('ie')) return [`${word}d`, `${word.slice(0, -2)}ying`];
  if (word.endsWith('e')) {
    return [`${word}d`, SILENT_E.test(word) ? `${word.slice(0, -1)}ing` : `${word}ing`];
  }
  return suffixStems(word).flatMap((stem) => PAST_AND_ING.map((suffix) => `${stem}${suffix}`));
}

/** A lower-case word and its regular inflections; anything but plain letters stays as it is. */
function inflect(word: string): string[] {
  if (!ALPHABETIC.test(word)) return [word];
  return [word, ...pluralForms(word), ...pastAndIngForms(word)];
}

/** Forms of a word or phrase; a phrase inflects its first word (gives up) or its last (ice creams). */
function targetForms(word: string): string[] {
  const tokens = toWordKey(word).split(' ').filter(Boolean);
  const first = tokens[0];
  const last = tokens[tokens.length - 1];
  if (first === undefined || last === undefined) return [];
  if (tokens.length === 1) return inflect(first);
  const rest = tokens.slice(1).join(' ');
  const head = tokens.slice(0, -1).join(' ');
  return [
    ...inflect(first).map((form) => `${form} ${rest}`),
    ...inflect(last).map((form) => `${head} ${form}`),
  ];
}

function formSource(form: string): string {
  return form.replace(REGEX_SYNTAX, '\\$&').replace(/'/g, "['‘’]").replace(/ /g, '\\s+');
}

/**
 * The exact text of the first whole-word, case-insensitive occurrence of `word` (or one of its
 * regular inflections) in `text`, or undefined. Straight and curly apostrophes are the same and
 * the words of a phrase may be separated by any whitespace.
 */
export function findWordForm(text: string, word: string): string | undefined {
  const forms = [...new Set(targetForms(word))];
  if (forms.length === 0) return undefined;
  const alternatives = forms.map(formSource).join('|');
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`, 'iu');
  return pattern.exec(text)?.[0];
}

/** Words of an English text: whitespace-separated pieces that contain a letter or a digit. */
export function countEnglishWords(text: string): number {
  return text.split(/\s+/).filter((piece) => HAS_LETTER_OR_DIGIT.test(piece)).length;
}

/** Items whose word has a non-empty word key, keeping the first item of every key. */
export function uniqueByWordKey<T>(items: readonly T[], wordOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = toWordKey(wordOf(item));
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
