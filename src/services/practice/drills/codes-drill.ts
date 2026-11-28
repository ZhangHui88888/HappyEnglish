/** Phone numbers and codes: digit groups with "double" / "oh", UK-style postcodes, references. */
import type { DictionaryAccent } from 'src/models/learning';
import { pick, pickWeighted, randomChars, randomInt } from './drill-random';
import type { DrillItem, DrillOptions, WeightedFactory } from './drill-types';
import { digitWord, letterName, spellOut } from './spoken-words';

interface PhoneLayout {
  prefix: string;
  /** Digits per written (and spoken) group. */
  groups: readonly number[];
}

const DIGITS = '0123456789';
const PHONE_LAYOUTS: ReadonlyArray<readonly [number, PhoneLayout]> = [
  // Mobile "07744 561 239", London "020 7946 0321", other landlines "01223 456 789".
  [3, { prefix: '07', groups: [5, 3, 3] }],
  [1, { prefix: '020', groups: [3, 4, 4] }],
  [2, { prefix: '01', groups: [5, 3, 3] }],
];
/**
 * Postcode letters. A code never starts with A: the voice reads a leading "A" as the article.
 * One-letter areas are the real ones; the inward part leaves out C I K M O V like Royal Mail,
 * and Q X Z as well.
 */
const SINGLE_AREAS = 'BEGLMNSW';
const AREA_FIRST = 'BCDEFGHKLMNPRSTW';
const AREA_SECOND = 'ABDEFGHLMNPRSTWY';
const DISTRICT_LETTERS = 'ABEHMNPRWXY';
const INWARD_LETTERS = 'ABDEFGHJLNPRSTUWY';
/** Consonants only, so a reference never reads as a word (and never starts with A). */
const REFERENCE_LETTERS = 'BCDFGHJKLMNPRSTVWXZ';

/** Characters of a code read aloud: letters by name, digits as words, repeats with "double". */
function spellCode(code: string, accent: DictionaryAccent): string {
  return spellOut(code, (char) => (/\d/.test(char) ? digitWord(char) : letterName(char, accent)));
}

function splitGroups(digits: string, sizes: readonly number[]): string[] {
  let start = 0;
  return sizes.map((size) => {
    start += size;
    return digits.slice(start - size, start);
  });
}

export function phoneItem({ random }: DrillOptions): DrillItem {
  const layout = pickWeighted(random, PHONE_LAYOUTS);
  const length = layout.groups.reduce((sum, size) => sum + size, 0);
  const digits = layout.prefix + randomChars(random, DIGITS, length - layout.prefix.length);
  const groups = splitGroups(digits, layout.groups);
  const spoken = groups.map((group) => spellOut(group, (digit) => digitWord(digit, 'oh'), ' '));
  const answer = groups.join(' ');
  return { answer, accepted: [answer, digits], spoken: spoken.join(', '), hint: 'phone' };
}

/** "CB2", "M1", "SW1A", "EH12". */
function outwardCode(random: DrillOptions['random']): string {
  const single = random() < 0.3;
  const area = single
    ? randomChars(random, SINGLE_AREAS, 1)
    : `${randomChars(random, AREA_FIRST, 1)}${randomChars(random, AREA_SECOND, 1)}`;
  const district = String(randomInt(random, 1, random() < 0.7 ? 9 : 29));
  const letter =
    district.length === 1 && random() < 0.15 ? randomChars(random, DISTRICT_LETTERS, 1) : '';
  return `${area}${district}${letter}`;
}

function postcodeItem({ random, accent }: DrillOptions): DrillItem {
  const outward = outwardCode(random);
  const inward = `${randomInt(random, 0, 9)}${randomChars(random, INWARD_LETTERS, 2)}`;
  const answer = `${outward} ${inward}`;
  return {
    answer,
    accepted: [answer, `${outward}${inward}`],
    spoken: `${spellCode(outward, accent)}; ${spellCode(inward, accent)}`,
    hint: 'postcode',
  };
}

function referenceItem({ random, accent }: DrillOptions): DrillItem {
  const letters = randomChars(random, REFERENCE_LETTERS, pick(random, [2, 3]));
  const digits = randomChars(random, DIGITS, pick(random, [3, 4]));
  const answer = `${letters}${digits}`;
  return {
    answer,
    accepted: [answer, `${letters} ${digits}`],
    spoken: spellCode(answer, accent),
    hint: 'reference',
  };
}

const CODE_ITEMS: readonly WeightedFactory[] = [
  [3, phoneItem],
  [2, postcodeItem],
  [2, referenceItem],
];

export function codeDrillItem(options: DrillOptions): DrillItem {
  return pickWeighted(options.random, CODE_ITEMS)(options);
}
