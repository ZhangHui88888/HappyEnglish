import { describe, expect, it } from 'vitest';
import { normalizeSpeechText } from '../../server/practice/media/speech-service';
import type { DictionaryAccent } from 'src/models/learning';
import { isDrillAnswerCorrect } from 'src/services/practice/drills/drill-answer';
import { drillExample, generateDrillItems } from 'src/services/practice/drills/drill-generator';
import { createSeededRandom } from 'src/services/practice/drills/drill-random';
import {
  DRILL_TYPES,
  type DrillItem,
  type DrillType,
} from 'src/services/practice/drills/drill-types';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { isSingleSpeechWord } from 'src/shared/practice-words';

const ACCENTS: readonly DictionaryAccent[] = ['en-GB', 'en-US'];
const SEEDS = Array.from({ length: 30 }, (_unused, index) => index * 7919 + 11);
const ITEMS_PER_RUN = 30;
/** Letters, digits, spaces and the punctuation the speech endpoint reads (SPEC 6.13). */
const SPEAKABLE = /^[A-Za-z0-9 ,.!?;:'-]+$/;

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const NUMBER_WORDS: Readonly<Record<string, number>> = {
  zero: 0,
  nought: 0,
  oh: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
const ORDINAL_WORDS: Readonly<Record<string, number>> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  eleventh: 11,
  twelfth: 12,
  thirteenth: 13,
  fourteenth: 14,
  fifteenth: 15,
  sixteenth: 16,
  seventeenth: 17,
  eighteenth: 18,
  nineteenth: 19,
  twentieth: 20,
  thirtieth: 30,
};

function runItems(type: DrillType, accent: DictionaryAccent, seed: number): DrillItem[] {
  return generateDrillItems(type, ITEMS_PER_RUN, { random: createSeededRandom(seed), accent });
}

function allItems(type: DrillType, accent: DictionaryAccent): DrillItem[] {
  return SEEDS.flatMap((seed) => runItems(type, accent, seed));
}

function numberWord(token: string): number {
  const value = NUMBER_WORDS[token];
  if (value === undefined) throw new Error(`not a number word: "${token}"`);
  return value;
}

/** "one thousand two hundred and fifty" → 1250. */
function wordsToNumber(text: string): number {
  let total = 0;
  let group = 0;
  for (const token of text.replace(/-/g, ' ').split(' ').filter(Boolean)) {
    if (token === 'and') continue;
    if (token === 'hundred') group *= 100;
    else if (token === 'thousand') {
      total += group * 1000;
      group = 0;
    } else group += numberWord(token);
  }
  return total + group;
}

/** "three point seven five" → 3.75. */
function decimalWords(text: string): number {
  const [whole = '', places = ''] = text.split(' point ');
  const digits = places.split(' ').map(numberWord).join('');
  return Number(`${wordsToNumber(whole)}.${digits || '0'}`);
}

/** Spoken amount, price or percentage → its value. */
function spokenValue(item: DrillItem): number {
  const price = /^(.*) (?:pounds?|dollars?)(?: (?:and )?(.*?))?(?: cents?)?$/.exec(item.spoken);
  if (item.hint === 'price' && price) {
    return wordsToNumber(price[1] ?? '') + wordsToNumber(price[2] ?? '') / 100;
  }
  const text = item.spoken.replace(/ percent$/, '');
  return text.includes(' point ') ? decimalWords(text) : wordsToNumber(text);
}

function writtenValue(answer: string): number {
  return Number(answer.replace(/[£$%,]/g, ''));
}

function ordinalValue(text: string): number {
  const [tens, ones] = text.split('-');
  if (ones === undefined) return ORDINAL_WORDS[text] ?? NaN;
  return numberWord(tens ?? '') + (ORDINAL_WORDS[ones] ?? NaN);
}

function spokenDate(spoken: string): { day: number; month: number } {
  const words = spoken.toLowerCase().split(' ');
  const month = MONTHS.findIndex((name) => words.includes(name));
  const ordinal = words.find((word) => word !== 'the' && word !== 'of' && !MONTHS.includes(word));
  return { day: ordinalValue(ordinal ?? ''), month };
}

function writtenDate(answer: string): { day: number; month: number } {
  const match = /^(?:(\d+) ([A-Za-z]+)|([A-Za-z]+) (\d+))$/.exec(answer);
  const day = Number(match?.[1] ?? match?.[4]);
  const month = MONTHS.indexOf((match?.[2] ?? match?.[3] ?? '').toLowerCase());
  return { day, month };
}

function spokenYear(spoken: string): number {
  if (spoken.startsWith('two thousand')) return 2000 + wordsToNumber(spoken.slice(12));
  const [century = '', ...rest] = spoken.split(' ');
  const tail = rest.join(' ');
  if (tail === 'hundred') return numberWord(century) * 100;
  return numberWord(century) * 100 + wordsToNumber(tail);
}

interface ClockTime {
  hour: number;
  minute: number;
  period: string;
}

const CLOCK_FRACTIONS: Readonly<Record<string, number>> = { quarter: 15, half: 30 };

function previousHour(hour: number): number {
  return hour === 1 ? 12 : hour - 1;
}

function spokenTime(spoken: string): ClockTime {
  const periodMatch = / ([ap])\.m\.$/.exec(spoken);
  const period = periodMatch ? `${periodMatch[1]}m` : '';
  const text = spoken.replace(/ [ap]\.m\.$/, '').replace(/ o'clock$/, '');
  const pastTo = /^(.+) (past|to) (.+)$/.exec(text);
  if (pastTo) {
    const [, amount = '', relation = '', hourText = ''] = pastTo;
    const minutes = CLOCK_FRACTIONS[amount] ?? wordsToNumber(amount);
    const hour = wordsToNumber(hourText);
    return relation === 'past'
      ? { hour, minute: minutes, period }
      : { hour: previousHour(hour), minute: 60 - minutes, period };
  }
  const [hourWord = '', ...minuteWords] = text.split(' ');
  return { hour: numberWord(hourWord), minute: wordsToNumber(minuteWords.join(' ')), period };
}

function writtenTime(answer: string): ClockTime {
  const match = /^(\d{1,2}):(\d{2})(?: (am|pm))?$/.exec(answer);
  return { hour: Number(match?.[1]), minute: Number(match?.[2]), period: match?.[3] ?? '' };
}

/** Characters a spelled code or number says, "double" / "triple" expanded. */
function spokenCharacters(spoken: string): string {
  const tokens = spoken
    .replace(/^It's /, '')
    .replace(/\.$/, '')
    .split(/[,;]?\s+/)
    .filter(Boolean);
  let text = '';
  let repeat = 1;
  for (const token of tokens) {
    if (token === 'double' || token === 'triple') {
      repeat = token === 'double' ? 2 : 3;
      continue;
    }
    const char = token === 'zed' || token === 'zee' ? 'Z' : (NUMBER_WORDS[token] ?? token);
    text += String(char).repeat(repeat);
    repeat = 1;
  }
  return text;
}

function expectParsesBack(item: DrillItem): void {
  const hint = item.hint ?? '';
  if (['number', 'decimal', 'price', 'percentage'].includes(hint)) {
    expect(spokenValue(item)).toBeCloseTo(writtenValue(item.answer), 6);
  } else if (hint === 'date') {
    expect(spokenDate(item.spoken)).toEqual(writtenDate(item.answer));
  } else if (hint === 'year') {
    expect(spokenYear(item.spoken)).toBe(Number(item.answer));
  } else if (hint === 'time') {
    expect(spokenTime(item.spoken)).toEqual(writtenTime(item.answer));
  } else {
    expect(spokenCharacters(item.spoken)).toBe(item.answer.replace(/ /g, '').toUpperCase());
  }
}

describe.each(DRILL_TYPES)('%s drill', (type) => {
  it.each(ACCENTS)('speaks only text the speech endpoints accept (%s)', (accent) => {
    for (const item of allItems(type, accent)) {
      expect(item.spoken).toMatch(SPEAKABLE);
      expect(item.spoken.length).toBeLessThanOrEqual(PRACTICE_LIMITS.speechTextLength);
      if (isSingleSpeechWord(item.spoken)) continue;
      // Already in the normalised form, so the server reads exactly this text.
      expect(normalizeSpeechText(item.spoken)).toBe(item.spoken);
    }
  });

  it.each(ACCENTS)('accepts the written answer and every accepted form (%s)', (accent) => {
    for (const item of allItems(type, accent)) {
      expect(item.accepted).toContain(item.answer);
      expect(item.hint).toBeDefined();
      for (const form of item.accepted)
        expect(isDrillAnswerCorrect(form, item.accepted)).toBe(true);
    }
  });

  it.each(ACCENTS)('writes answers that parse back to what is spoken (%s)', (accent) => {
    for (const item of allItems(type, accent)) expectParsesBack(item);
  });

  it('gives the same items for the same seed and accent', () => {
    expect(runItems(type, 'en-GB', 42)).toEqual(runItems(type, 'en-GB', 42));
    expect(runItems(type, 'en-GB', 42)).not.toEqual(runItems(type, 'en-GB', 43));
  });

  it('does not repeat an answer inside a run', () => {
    for (const seed of SEEDS) {
      const answers = runItems(type, 'en-US', seed).map((item) => item.answer.toLowerCase());
      expect(new Set(answers).size).toBe(ITEMS_PER_RUN);
    }
  });

  it('has a fixed example', () => {
    const example = drillExample(type, 'en-GB');
    expect(drillExample(type, 'en-GB')).toEqual(example);
    expectParsesBack(example);
  });
});

describe('drill item details', () => {
  const numbers = allItems('numbers', 'en-GB');
  const dates = [...allItems('dates', 'en-GB'), ...allItems('dates', 'en-US')];
  const codes = allItems('codes', 'en-GB');
  const names = allItems('names', 'en-GB');

  it('shows typical examples on the drill cards', () => {
    expect(drillExample('numbers', 'en-GB')).toMatchObject({
      answer: '£38.50',
      spoken: 'thirty-eight pounds fifty',
    });
    expect(drillExample('dates', 'en-GB').answer).toBe('14 January');
    expect(drillExample('dates', 'en-US').answer).toBe('January 14');
    expect(drillExample('codes', 'en-GB').spoken).toContain('double five');
    expect(drillExample('names', 'en-GB')).toMatchObject({
      answer: 'Harrington',
      spoken: "It's H, A, double R, I, N, G, T, O, N.",
    });
  });

  it('draws evenly spread random numbers from a seed', () => {
    const random = createSeededRandom(1);
    const deciles = new Array<number>(10).fill(0);
    for (let draw = 0; draw < 20_000; draw += 1) {
      const value = random();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      deciles[Math.floor(value * 10)] = (deciles[Math.floor(value * 10)] ?? 0) + 1;
    }
    for (const count of deciles) expect(count).toBeGreaterThan(1_800);
  });

  it('produces every kind of item of a drill', () => {
    const hints = (items: DrillItem[]) => [...new Set(items.map((item) => item.hint))].sort();
    expect(hints(numbers)).toEqual(['decimal', 'number', 'percentage', 'price']);
    expect(hints(dates)).toEqual(['date', 'time', 'year']);
    expect(hints(codes)).toEqual(['phone', 'postcode', 'reference']);
    expect(hints(names)).toEqual(['place', 'surname', 'word']);
  });

  it('reads prices like "twelve pounds fifty" and accepts the short forms', () => {
    const price = numbers.find((item) => /^£\d+\.\d0$/.test(item.answer));
    expect(price).toBeDefined();
    const amount = price?.answer.slice(1) ?? '';
    expect(price?.spoken).toMatch(/^[a-z -]+ pounds? [a-z-]+$/);
    expect(price?.accepted).toEqual(
      expect.arrayContaining([amount, amount.replace(/0$/, ''), `£${amount.replace(/0$/, '')}`]),
    );
    const dollars = numbers.find(
      (item) => item.answer.startsWith('$') && item.answer.includes('.'),
    );
    expect(dollars?.spoken).toMatch(/ dollars? and [a-z-]+ cents?$/);
  });

  it('includes -teen / -ty numbers and thousands with separators', () => {
    const answers = numbers.map((item) => item.answer);
    expect(answers.some((answer) => /^1[3-9]$/.test(answer))).toBe(true);
    expect(answers.some((answer) => /^[3-9]0$/.test(answer))).toBe(true);
    const thousand = numbers.find((item) => /^\d{1,3},\d{3}$/.test(item.answer));
    expect(thousand?.accepted).toContain(thousand?.answer.replace(',', ''));
  });

  it('writes dates the way the accent does and accepts the other orders', () => {
    const british = allItems('dates', 'en-GB').find((item) => item.hint === 'date');
    const american = allItems('dates', 'en-US').find((item) => item.hint === 'date');
    expect(british?.answer).toMatch(/^\d+ [A-Z][a-z]+$/);
    expect(american?.answer).toMatch(/^[A-Z][a-z]+ \d+$/);
    for (const item of dates.filter((entry) => entry.hint === 'date')) {
      const { day, month } = writtenDate(item.answer);
      const name = item.answer.replace(/[\d ]/g, '');
      const teen = [11, 12, 13].includes(day);
      const suffix = (teen ? undefined : ['th', 'st', 'nd', 'rd'][day % 10]) ?? 'th';
      expect(month).toBeGreaterThanOrEqual(0);
      expect(item.accepted).toEqual(
        expect.arrayContaining([`${day} ${name}`, `${name} ${day}`, `${day}${suffix} ${name}`]),
      );
    }
  });

  it('says clock times both ways and accepts "7.30" for "7:30"', () => {
    const spoken = dates.filter((item) => item.hint === 'time').map((item) => item.spoken);
    expect(spoken.some((text) => text.startsWith('half past '))).toBe(true);
    expect(spoken.some((text) => / to /.test(text))).toBe(true);
    expect(spoken.some((text) => /p\.m\.$/.test(text))).toBe(true);
    const evening = dates.find((item) => item.hint === 'time' && item.answer.endsWith(' pm'));
    const hour = Number(evening?.answer.split(':')[0]);
    expect(evening?.accepted).toContain(evening?.answer.replace(':', '.'));
    expect(evening?.accepted.some((form) => form.startsWith(`${(hour % 12) + 12}:`))).toBe(true);
  });

  it('reads phone numbers with "oh" and "double" and codes with letter names', () => {
    const phones = codes.filter((item) => item.hint === 'phone');
    expect(phones.every((item) => item.spoken.startsWith('oh '))).toBe(true);
    expect(phones.some((item) => / double /.test(item.spoken))).toBe(true);
    const postcode = codes.find((item) => item.hint === 'postcode');
    expect(postcode?.answer).toMatch(/^[A-Z]{1,2}\d{1,2}[A-Z]? \d[A-Z]{2}$/);
    expect(postcode?.accepted).toContain(postcode?.answer.replace(' ', ''));
    expect(codes.some((item) => item.answer.startsWith('A'))).toBe(false);
  });

  it('spells names letter by letter with "double" and the accent’s Z', () => {
    expect(names.some((item) => / double [A-Z],/.test(item.spoken))).toBe(true);
    expect(names.every((item) => item.spoken.startsWith("It's "))).toBe(true);
    const zed = names.find((item) => item.answer.toUpperCase().includes('Z'));
    expect(zed?.spoken).toContain('zed');
    const american = allItems('names', 'en-US').find((item) => item.answer === zed?.answer);
    expect(american?.spoken).toContain('zee');
  });
});
