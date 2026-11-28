/**
 * Tidies an example sentence taken from a translated novel chapter (SPEC 6.5). The sentence
 * splitter can cut a quotation or a bracket in half (`“Having a … done!`, `… seconds.】`) and
 * machine translations leave a space after an apostrophe (`I' m`). Unpaired quotation marks
 * and brackets are removed, the apostrophe is closed up and spaces are collapsed. A sentence
 * that no longer contains the word as it was matched is dropped.
 */

/** Opening and closing marks that come in pairs ('’' is left alone: it is also an apostrophe). */
const PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['“', '”'],
  ['「', '」'],
  ['『', '』'],
  ['【', '】'],
  ['《', '》'],
  ['〈', '〉'],
  ['（', '）'],
  ['(', ')'],
  ['[', ']'],
];
const STRAIGHT_QUOTE = '"';
/** `I' m`, `you' re`, `don' t`: a contraction split by a space after its apostrophe. */
const SPLIT_CONTRACTION = /(\p{L})(['’]) (m|s|re|ve|ll|d)\b|(n)(['’]) (t)\b/gu;
const SPACES = /\s+/g;

/** Positions of the marks of one pair that have no partner. */
function unpairedPositions(text: string, [open, close]: readonly [string, string]): number[] {
  const opened: number[] = [];
  const unpaired: number[] = [];
  [...text].forEach((character, position) => {
    if (character === open) opened.push(position);
    else if (character === close && opened.pop() === undefined) unpaired.push(position);
  });
  return [...unpaired, ...opened];
}

/**
 * An odd straight quote: the first one when the sentence only closes a quotation it did not
 * open (`… me," he said, "at the station."`), else the last one.
 */
function strayStraightQuote(text: string, characters: readonly string[]): number[] {
  const positions = characters.flatMap((character, position) =>
    character === STRAIGHT_QUOTE ? [position] : [],
  );
  if (positions.length % 2 === 0) return [];
  const trimmed = text.trim();
  const closesOnly = !trimmed.startsWith(STRAIGHT_QUOTE) && trimmed.endsWith(STRAIGHT_QUOTE);
  return [(closesOnly ? positions[0] : positions.at(-1)) ?? -1];
}

function withoutUnpairedMarks(text: string): string {
  const characters = [...text];
  const dropped = new Set([
    ...PAIRS.flatMap((pair) => unpairedPositions(text, pair)),
    ...strayStraightQuote(text, characters),
  ]);
  return characters.filter((_character, position) => !dropped.has(position)).join('');
}

/**
 * The sentence with unpaired quotation marks and brackets removed, split contractions closed
 * up and spaces collapsed; `undefined` when `match` (the word as it was found) is gone.
 */
export function cleanExampleSentence(sentence: string, match: string): string | undefined {
  const cleaned = withoutUnpairedMarks(sentence)
    .replace(SPLIT_CONTRACTION, (...parts: string[]) => parts.slice(1, 7).join(''))
    .replace(SPACES, ' ')
    .trim();
  return match !== '' && cleaned.includes(match) ? cleaned : undefined;
}
