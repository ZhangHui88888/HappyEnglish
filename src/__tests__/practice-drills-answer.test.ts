import { describe, expect, it } from 'vitest';
import {
  isDrillAnswerCorrect,
  normalizeDrillAnswer,
} from 'src/services/practice/drills/drill-answer';
import {
  drillActivityInput,
  judgeDrillAnswer,
  summarizeDrill,
  type DrillResult,
} from 'src/services/practice/drills/drill-session';
import {
  DEFAULT_DRILL_COUNT,
  isDrillType,
  parseDrillCount,
  type DrillItem,
} from 'src/services/practice/drills/drill-types';
import {
  cardinalWords,
  letterName,
  ordinalNumber,
  ordinalWords,
  spellOut,
} from 'src/services/practice/drills/spoken-words';

const PRICE: DrillItem = {
  answer: '£12.50',
  accepted: ['£12.50', '£12.5', '12.50', '12.5'],
  spoken: 'twelve pounds fifty',
  hint: 'price',
};
const PHONE: DrillItem = {
  answer: '07744 561 239',
  accepted: ['07744 561 239', '07744561239'],
  spoken: 'oh seven double seven four four, five six one, two three nine',
  hint: 'phone',
};
const NAME: DrillItem = {
  answer: 'Smyth',
  accepted: ['Smyth'],
  spoken: "It's S, M, Y, T, H.",
  hint: 'surname',
};

describe('normalizeDrillAnswer', () => {
  it('ignores case, outer and repeated spaces and curly apostrophes', () => {
    expect(normalizeDrillAnswer('  March   3RD ')).toBe('march 3rd');
    expect(normalizeDrillAnswer('5 o’clock')).toBe("5 o'clock");
  });

  it('removes thousands separators and the gaps between digit groups', () => {
    expect(normalizeDrillAnswer('1,250')).toBe('1250');
    expect(normalizeDrillAnswer('250,000')).toBe('250000');
    expect(normalizeDrillAnswer('1 250')).toBe('1250');
    expect(normalizeDrillAnswer('0774-456 1239')).toBe('07744561239');
    // Not a thousands separator: stays, so "1,25" never equals "125".
    expect(normalizeDrillAnswer('1,25')).toBe('1,25');
  });

  it('turns full-width input into ASCII and joins currency signs and "%"', () => {
    expect(normalizeDrillAnswer('１２．５')).toBe('12.5');
    expect(normalizeDrillAnswer('￡ 12.50')).toBe('£12.50');
    expect(normalizeDrillAnswer('15 %')).toBe('15%');
  });
});

describe('isDrillAnswerCorrect', () => {
  it.each([
    ['£12.50', true],
    ['12.5', true],
    ['£ 12.50', true],
    ['12.05', false],
    ['£12', false],
  ])('price "%s" → %s', (input, expected) => {
    expect(isDrillAnswerCorrect(input, PRICE.accepted)).toBe(expected);
  });

  it('accepts digit groups written in any grouping', () => {
    expect(isDrillAnswerCorrect('07744561239', PHONE.accepted)).toBe(true);
    expect(isDrillAnswerCorrect('077 4456 1239', PHONE.accepted)).toBe(true);
    expect(isDrillAnswerCorrect('07744 561 238', PHONE.accepted)).toBe(false);
  });

  it('compares spelled names case-insensitively, letter for letter', () => {
    expect(isDrillAnswerCorrect('smyth', NAME.accepted)).toBe(true);
    expect(isDrillAnswerCorrect('SMYTH ', NAME.accepted)).toBe(true);
    expect(isDrillAnswerCorrect('Smith', NAME.accepted)).toBe(false);
  });

  it('never accepts an empty answer', () => {
    expect(isDrillAnswerCorrect('   ', ['', ' '])).toBe(false);
  });
});

describe('drill results', () => {
  const results: DrillResult[] = [
    judgeDrillAnswer(PRICE, ' 12.5 '),
    judgeDrillAnswer(PHONE, '07744 561 238'),
    { item: NAME, outcome: 'skipped', input: '' },
  ];

  it('judges an answer and keeps the trimmed input', () => {
    expect(results[0]).toEqual({ item: PRICE, outcome: 'correct', input: '12.5' });
    expect(results[1]?.outcome).toBe('wrong');
  });

  it('summarises a run: skipped items count as missed, not as wrong', () => {
    expect(summarizeDrill(results)).toEqual({
      total: 3,
      correct: 1,
      wrong: 1,
      skipped: 1,
      accuracy: 0.5,
      missed: [results[1], results[2]],
    });
    expect(summarizeDrill([results[2] as DrillResult]).accuracy).toBeNull();
  });

  it('stores one completed activity session with the totals in meta', () => {
    const input = {
      type: 'codes',
      title: 'Phone numbers and codes',
      localDate: '2026-11-28',
      activeMs: 61_000,
      summary: summarizeDrill(results),
    } as const;
    expect(drillActivityInput({ ...input, subset: false })).toEqual({
      kind: 'drill',
      mode: 'codes',
      title: 'Phone numbers and codes',
      localDate: '2026-11-28',
      activeMs: 61_000,
      isCompleted: true,
      totalItems: 3,
      completedItems: 3,
      correctItems: 1,
      wrongItems: 1,
      meta: { skippedItems: 1, missed: ['07744 561 239', 'Smyth'] },
    });
    expect(drillActivityInput({ ...input, subset: true }).meta).toEqual({
      skippedItems: 1,
      missed: ['07744 561 239', 'Smyth'],
      subset: true,
    });
  });
});

describe('drill route values', () => {
  it('knows the four drill types', () => {
    expect(['numbers', 'dates', 'codes', 'names'].every(isDrillType)).toBe(true);
    expect(isDrillType('words')).toBe(false);
    expect(isDrillType(['numbers'])).toBe(false);
  });

  it('reads the item count from the query, falling back to the default', () => {
    expect(parseDrillCount('20')).toBe(20);
    expect(parseDrillCount('50')).toBe(50);
    expect(parseDrillCount('0')).toBe(DEFAULT_DRILL_COUNT);
    expect(parseDrillCount('51')).toBe(DEFAULT_DRILL_COUNT);
    expect(parseDrillCount('2.5')).toBe(DEFAULT_DRILL_COUNT);
    expect(parseDrillCount(undefined)).toBe(DEFAULT_DRILL_COUNT);
  });
});

describe('spoken words', () => {
  it.each([
    [0, 'zero'],
    [17, 'seventeen'],
    [70, 'seventy'],
    [345, 'three hundred and forty-five'],
    [1250, 'one thousand two hundred and fifty'],
    [3045, 'three thousand and forty-five'],
    [250_000, 'two hundred and fifty thousand'],
  ])('cardinal %i → "%s"', (value, words) => {
    expect(cardinalWords(value)).toBe(words);
  });

  it('writes ordinals as words and with suffixes', () => {
    expect([1, 2, 3, 12, 20, 21, 30].map(ordinalWords)).toEqual([
      'first',
      'second',
      'third',
      'twelfth',
      'twentieth',
      'twenty-first',
      'thirtieth',
    ]);
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map(ordinalNumber)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
    ]);
  });

  it('says repeated characters with "double" and "triple"', () => {
    const say = (char: string) => (char === '0' ? 'oh' : char);
    expect(spellOut('4588', say)).toBe('4, 5, double 8');
    expect(spellOut('7770', say, ' ')).toBe('triple 7 oh');
    expect(spellOut('22222', say)).toBe('double 2, triple 2');
  });

  it('names Z by accent and every other letter by its capital', () => {
    expect(letterName('z', 'en-GB')).toBe('zed');
    expect(letterName('Z', 'en-US')).toBe('zee');
    expect(letterName('h', 'en-GB')).toBe('H');
  });
});
