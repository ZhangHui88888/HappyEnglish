/** Spelled names: surnames, place names and tricky words read letter by letter. */
import type { DictionaryAccent } from 'src/models/learning';
import { pick, pickWeighted } from './drill-random';
import type { DrillHint, DrillItem, DrillOptions } from './drill-types';
import { letterName, spellOut } from './spoken-words';

const SURNAMES = [
  'Smyth',
  'Harrington',
  'Thompson',
  'Fairbanks',
  'Whitfield',
  'McAllister',
  'Gallagher',
  'Pemberton',
  'Ashworth',
  'Kowalski',
  'Jeffries',
  'Rowley',
  'Mackenzie',
  'Okafor',
  'Nakamura',
  'Fernandez',
  'Bellamy',
  'Cartwright',
  'Doherty',
  'Ellwood',
  'Hughes',
  'Lockhart',
  'Phillips',
  'Sinclair',
  'Vaughan',
  'Whittaker',
  'Brennan',
  'Carlisle',
  'Fitzgerald',
  'Quinn',
];
const PLACES = [
  'Hazelwood',
  'Bridgeford',
  'Elmhurst',
  'Westbourne',
  'Cranfield',
  'Kingsley',
  'Oakridge',
  'Thornbury',
  'Pennington',
  'Ashcombe',
  'Bellingham',
  'Greenhill',
  'Marlborough',
  'Redcliffe',
  'Shelbourne',
  'Wycombe',
  'Fenwick',
  'Glenmore',
  'Hollingsworth',
  'Ravenscroft',
];
/** Words that answers in listening tests often misspell (same spelling in British and US English). */
const WORDS = [
  'accommodation',
  'necessary',
  'questionnaire',
  'environment',
  'government',
  'library',
  'restaurant',
  'Wednesday',
  'February',
  'equipment',
  'committee',
  'business',
  'beginning',
  'separate',
  'address',
  'occasionally',
  'recommend',
  'temperature',
  'vegetable',
  'souvenir',
  'brochure',
  'insurance',
  'parliament',
  'conscious',
];
const LISTS: ReadonlyArray<readonly [number, readonly [DrillHint, readonly string[]]]> = [
  [3, ['surname', SURNAMES]],
  [2, ['place', PLACES]],
  [2, ['word', WORDS]],
];

function spelledItem(word: string, hint: DrillHint, accent: DictionaryAccent): DrillItem {
  const letters = spellOut(word.toUpperCase(), (letter) => letterName(letter, accent));
  // "It's" first: a spelling that starts with the letter A would otherwise be read as "a".
  return { answer: word, accepted: [word], spoken: `It's ${letters}.`, hint };
}

export function surnameItem({ random, accent }: DrillOptions): DrillItem {
  return spelledItem(pick(random, SURNAMES), 'surname', accent);
}

export function nameDrillItem({ random, accent }: DrillOptions): DrillItem {
  const [hint, list] = pickWeighted(random, LISTS);
  return spelledItem(pick(random, list), hint, accent);
}
