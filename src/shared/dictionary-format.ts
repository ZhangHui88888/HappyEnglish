/**
 * Formatting of dictionary data (ECDICT notation) shared by the browser and the Bun server.
 * Pure module with type-only imports; it never produces UI text.
 */
import type { WordSense } from 'src/models/practice';

/** Part-of-speech tags that open a definition line in the dictionary data. */
const POS_TAGS = new Set([
  'n',
  'a',
  'adj',
  'ad',
  'adv',
  'v',
  'vt',
  'vi',
  'aux',
  'art',
  'prep',
  'pron',
  'conj',
  'int',
  'interj',
  'num',
  'pl',
  'abbr',
  'pref',
  'suf',
  'suff',
  'vbl',
  'comb',
  'pp',
  'phr',
  'un',
  'na',
  'det',
  'exclam',
  'quant',
]);
/**
 * A run of "tag." tokens written without gaps ("n.", "vt.vi.") that is not glued to a
 * following letter, plus the spaces or "&" after it ("n. & adj.").
 */
const POS_GROUP = /^((?:[A-Za-z]{1,6}\.)+)(?![A-Za-z])[\s&]*/;
const SENSE_SEPARATORS = new Set([',', ';', '，', '；']);
const OPENING_BRACKETS = new Set(['(', '（', '[', '【']);
const CLOSING_BRACKETS = new Set([')', '）', ']', '】']);
const DEFAULT_SHORT_LENGTH = 24;

/** Separators between alternative pronunciations: "," or ";" (spaces around) or "." before a space. */
const VARIANT_SEPARATOR = /\s*[,;]\s*|\.\s+/;
/** A "." glued between two letters (a length mark may precede it). */
const GLUED_DOT = /(?<=[\p{L}:ː])\.(?=\p{L})/u;

/**
 * The first of several pronunciations ("/a/, /b/", "kɑ:st. kæst", "bæθ.bɑ:θ"). ECDICT also writes
 * a secondary stress as "." (".kәuә'les", "'raundә.baut"): in a notation with a primary stress a
 * dot is a stress mark, between the letters of one without it a dot separates two variants.
 */
function firstVariant(value: string): string {
  const first = value.split(VARIANT_SEPARATOR).find((part) => part.trim()) ?? '';
  return /['ˈ]/.test(first) ? first : (first.split(GLUED_DOT)[0] ?? first);
}

/**
 * IPA for display: the first pronunciation only, ECDICT's `.` stress mark → ˌ, `'` → ˈ, `:` → ː,
 * `ә` → ə, wrapped in slashes unless the notation already carries slashes or brackets. Empty
 * input gives ''.
 */
export function normalizePhonetic(raw?: string | null): string {
  const value = raw?.trim();
  if (!value) return '';
  const normalized = firstVariant(value)
    .trim()
    .replace(/\.+$/, '')
    .replace(/\./g, 'ˌ')
    .replace(/'/g, 'ˈ')
    .replace(/:/g, 'ː')
    .replace(/ә/g, 'ə');
  if (!normalized) return '';
  return /[/[\]]/.test(normalized) ? normalized : `/${normalized}/`;
}

/**
 * Removes the leading "pos." of every definition line whose part of speech is listed in
 * `partsOfSpeech` (shown separately by the caller). Gives '' when there is no definition.
 */
export function stripPosPrefixes(definition: string, partsOfSpeech: string[]): string {
  if (!definition) return '';
  const parts = new Set(partsOfSpeech.map((part) => part.toLowerCase()));
  return definition
    .split(/\r?\n/)
    .map((line) =>
      line.replace(/^\s*([a-z]{1,6})\.\s+/i, (prefix, part: string) =>
        parts.has(part.toLowerCase()) ? '' : prefix,
      ),
    )
    .join('\n');
}

function parseLine(line: string): WordSense {
  const tags: string[] = [];
  let rest = line;
  for (let group = POS_GROUP.exec(rest); group; group = POS_GROUP.exec(rest)) {
    const groupTags = (group[1] ?? '').toLowerCase().split('.').filter(Boolean);
    // "e.g. …", "a.m. …" or "U.S. …" are text, not parts of speech.
    if (!groupTags.every((tag) => POS_TAGS.has(tag))) break;
    tags.push(...groupTags);
    rest = rest.slice(group[0].length);
  }
  const text = rest.trim();
  if (tags.length === 0 || !text) return { pos: '', text: line };
  return { pos: tags.map((tag) => `${tag}.`).join('/'), text };
}

/**
 * One sense per non-empty definition line: `{ pos: 'n.', text: '书, 书籍' }`. A line without a
 * known part of speech keeps everything in `text` with `pos: ''`; "vt.vi." becomes "vt./vi.".
 */
export function parseSenses(definition: string): WordSense[] {
  return definition
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(parseLine);
}

/** Splits "书, 书籍(总称, 泛指); 帐簿" at the separators that are not inside brackets. */
function splitMeanings(text: string): string[] {
  const meanings: string[] = [];
  let depth = 0;
  let current = '';
  for (const character of text) {
    if (OPENING_BRACKETS.has(character)) depth += 1;
    else if (CLOSING_BRACKETS.has(character)) depth = Math.max(0, depth - 1);
    if (depth === 0 && SENSE_SEPARATORS.has(character)) {
      meanings.push(current.trim());
      current = '';
    } else {
      current += character;
    }
  }
  meanings.push(current.trim());
  return meanings.filter(Boolean);
}

const lengthOf = (text: string): number => Array.from(text).length;

function fitMeanings(meanings: string[], budget: number): string {
  const [first = '', second] = meanings;
  if (second !== undefined && lengthOf(first) + lengthOf(second) + 2 <= budget) {
    return `${first}, ${second}`;
  }
  if (lengthOf(first) <= budget) return first;
  const kept = Array.from(first).slice(0, Math.max(0, budget - 1));
  return `${kept.join('')}…`;
}

/**
 * Compact meaning for options and hints: the part of speech of the first sense plus its first
 * one or two meanings. `pos`, one space and `text` together stay within `maxLength` characters
 * (a longer first meaning is cut and ends with "…"). `undefined` when no sense has text.
 */
export function shortDefinition(
  senses: WordSense[],
  maxLength = DEFAULT_SHORT_LENGTH,
): WordSense | undefined {
  for (const sense of senses) {
    const meanings = splitMeanings(sense.text);
    if (meanings.length > 0) {
      const reserved = sense.pos ? lengthOf(sense.pos) + 1 : 0;
      return { pos: sense.pos, text: fitMeanings(meanings, Math.max(1, maxLength - reserved)) };
    }
  }
  return undefined;
}
