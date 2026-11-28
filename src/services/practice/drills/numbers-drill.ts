/** Numbers and money: -teen / -ty, larger cardinals, decimals, prices and percentages. */
import { pick, pickWeighted, randomInt, unique } from './drill-random';
import type { DrillItem, DrillOptions, RandomSource, WeightedFactory } from './drill-types';
import { cardinalWords, digitWord, zeroWord } from './spoken-words';

interface Currency {
  symbol: string;
  unit: readonly [one: string, many: string];
  /** The spoken cents that follow the unit: "fifty", "and fifty cents". */
  cents: (cents: number) => string;
}

const POUND: Currency = {
  symbol: '£',
  unit: ['pound', 'pounds'],
  cents: (cents) => cardinalWords(cents),
};
const DOLLAR: Currency = {
  symbol: '$',
  unit: ['dollar', 'dollars'],
  cents: (cents) => `and ${cardinalWords(cents)} ${cents === 1 ? 'cent' : 'cents'}`,
};

/** Pence of everyday prices; whole amounts come up twice as often. */
const PENCE = [0, 0, 10, 20, 25, 30, 40, 45, 50, 50, 60, 75, 80, 90, 95, 99];

type Amount = readonly [whole: number, cents: number];

const AMOUNTS: ReadonlyArray<readonly [number, (random: RandomSource) => Amount]> = [
  [5, (random) => [randomInt(random, 1, 99), pick(random, PENCE)]],
  [2, (random) => [randomInt(random, 100, 999), pick(random, [0, 0, 50, 99])]],
  // Rents and fees: 500 – 3,000 in steps of 50.
  [1, (random) => [randomInt(random, 10, 60) * 50, 0]],
];

/** -teen or -ty (13 / 30 … 19 / 90): the classic listening trap. */
function teenOrTen(random: RandomSource): number {
  const base = randomInt(random, 3, 9);
  return random() < 0.5 ? 10 + base : base * 10;
}

const CARDINALS: ReadonlyArray<readonly [number, (random: RandomSource) => number]> = [
  [2, teenOrTen],
  [1, (random) => randomInt(random, 21, 99)],
  [2, (random) => randomInt(random, 101, 999)],
  [3, (random) => randomInt(random, 100, 9_999) * 10],
  [1, (random) => randomInt(random, 10, 999) * 1000],
];

/** 1250 → "1,250". */
function groupThousands(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const twoDigits = (n: number): string => String(n).padStart(2, '0');

function cardinalItem({ random }: DrillOptions): DrillItem {
  const n = pickWeighted(random, CARDINALS)(random);
  const answer = groupThousands(n);
  return {
    answer,
    accepted: unique([answer, String(n)]),
    spoken: cardinalWords(n),
    hint: 'number',
  };
}

/** One or two decimals that do not end in 0: "5", "25", "05". */
function decimalPlaces(random: RandomSource): string {
  if (random() < 0.5) return String(randomInt(random, 1, 9));
  const hundredths = randomInt(random, 1, 99);
  return hundredths % 10 === 0 ? String(hundredths / 10) : twoDigits(hundredths);
}

function decimalItem({ random, accent }: DrillOptions): DrillItem {
  const whole = random() < 0.25 ? 0 : randomInt(random, 1, 20);
  const places = decimalPlaces(random);
  const answer = `${whole}.${places}`;
  const head = whole === 0 ? zeroWord(accent) : cardinalWords(whole);
  const digits = [...places].map((digit) => digitWord(digit, zeroWord(accent))).join(' ');
  return {
    answer,
    accepted: whole === 0 ? [answer, `.${places}`] : [answer],
    spoken: `${head} point ${digits}`,
    hint: 'decimal',
  };
}

function spokenPrice(currency: Currency, whole: number, cents: number): string {
  const [one, many] = currency.unit;
  const head = `${cardinalWords(whole)} ${whole === 1 ? one : many}`;
  return cents === 0 ? head : `${head} ${currency.cents(cents)}`;
}

/** £12.50 → "£12.50", "£12.5", "12.50", "12.5"; £12 → "£12", "£12.00", "12", "12.00". */
function writtenPrices(symbol: string, amount: string, cents: number): string[] {
  const shortCents = cents % 10 === 0 ? [`${amount}.${cents / 10}`] : [];
  const numbers =
    cents === 0 ? [amount, `${amount}.00`] : [`${amount}.${twoDigits(cents)}`, ...shortCents];
  return [...numbers.map((number) => `${symbol}${number}`), ...numbers];
}

export function priceItem({ random }: DrillOptions): DrillItem {
  const currency = pickWeighted(random, [
    [3, POUND],
    [2, DOLLAR],
  ]);
  const [whole, cents] = pickWeighted(random, AMOUNTS)(random);
  const amount = groupThousands(whole);
  const accepted = writtenPrices(currency.symbol, amount, cents);
  return {
    answer: accepted[0] ?? amount,
    accepted,
    spoken: spokenPrice(currency, whole, cents),
    hint: 'price',
  };
}

function percentageItem({ random }: DrillOptions): DrillItem {
  const whole = randomInt(random, 1, 99);
  const half = random() < 0.2;
  const value = half ? `${whole}.5` : String(whole);
  const answer = `${value}%`;
  return {
    answer,
    accepted: [answer, value, `${value} percent`, `${value} per cent`],
    spoken: `${cardinalWords(whole)}${half ? ' point five' : ''} percent`,
    hint: 'percentage',
  };
}

const NUMBER_ITEMS: readonly WeightedFactory[] = [
  [4, cardinalItem],
  [1, decimalItem],
  [4, priceItem],
  [2, percentageItem],
];

export function numberDrillItem(options: DrillOptions): DrillItem {
  return pickWeighted(options.random, NUMBER_ITEMS)(options);
}
