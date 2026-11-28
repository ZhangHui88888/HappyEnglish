import { describe, expect, it } from 'vitest';
import {
  HttpError,
  intInRange,
  localDateParam,
  optionalString,
  requiredInt,
  requiredString,
  stringArray,
} from '../../server/http-helpers';

/** Runs a validator and expects HttpError(400, 'validation_failed'). */
function expectRejected(run: () => unknown): void {
  let thrown: unknown;
  try {
    run();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(HttpError);
  expect(thrown).toMatchObject({ status: 400, code: 'validation_failed' });
}

describe('requiredString', () => {
  it('returns the trimmed text', () => {
    expect(requiredString('  IELTS core  ', 'title')).toBe('IELTS core');
    expect(requiredString('a', 'title', 1)).toBe('a');
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a number', 42],
    ['a boolean', true],
    ['an array', ['a']],
    ['an empty string', ''],
    ['spaces only', '   '],
    ['line breaks only', '\n\t'],
  ])('rejects %s', (_label, value) => {
    expectRejected(() => requiredString(value, 'title'));
  });

  it('measures maxLength after trimming', () => {
    expect(requiredString(`  ${'a'.repeat(80)}  `, 'title', 80)).toHaveLength(80);
    expectRejected(() => requiredString('a'.repeat(81), 'title', 80));
  });

  it('names the field in the log message', () => {
    expect(() => requiredString('', 'chapters[0].text')).toThrow('chapters[0].text');
  });
});

describe('optionalString', () => {
  it('treats undefined and null as absent', () => {
    expect(optionalString(undefined, 'note')).toBeUndefined();
    expect(optionalString(null, 'note')).toBeUndefined();
  });

  it('returns the trimmed text, keeping an empty string so callers can clear a field', () => {
    expect(optionalString('  记得复习 ', 'note')).toBe('记得复习');
    expect(optionalString('', 'note')).toBe('');
    expect(optionalString('   ', 'note')).toBe('');
  });

  it('rejects non-strings and over-long text', () => {
    expectRejected(() => optionalString(7, 'note'));
    expectRejected(() => optionalString({}, 'note'));
    expectRejected(() => optionalString('a'.repeat(301), 'note', 300));
    expect(optionalString('a'.repeat(300), 'note', 300)).toHaveLength(300);
  });
});

describe('requiredInt', () => {
  it('accepts integers and digit-only strings', () => {
    expect(requiredInt(42, 'id')).toBe(42);
    expect(requiredInt('42', 'id')).toBe(42);
    expect(requiredInt(-3, 'delta')).toBe(-3);
    expect(requiredInt('-3', 'delta')).toBe(-3);
    expect(requiredInt(0, 'count')).toBe(0);
    expect(requiredInt('007', 'id')).toBe(7);
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['an empty string', ''],
    ['letters', 'abc'],
    ['a decimal string', '1.5'],
    ['exponent notation', '1e3'],
    ['a padded string', ' 7'],
    ['hex notation', '0x10'],
    ['a fraction', 1.5],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['an unsafe integer', 2 ** 53],
    ['a 20-digit string', '12345678901234567890'],
    ['a boolean', true],
    ['an array', [1]],
  ])('rejects %s', (_label, value) => {
    expectRejected(() => requiredInt(value, 'id'));
  });
});

describe('intInRange', () => {
  it('returns values inside the closed range', () => {
    expect(intInRange(7, 'days', 7, 90)).toBe(7);
    expect(intInRange('90', 'days', 7, 90)).toBe(90);
  });

  it('rejects values outside the range instead of clamping', () => {
    expectRejected(() => intInRange(6, 'days', 7, 90, 7));
    expectRejected(() => intInRange('91', 'days', 7, 90, 7));
  });

  it('uses the fallback only when the value is absent', () => {
    expect(intInRange(undefined, 'days', 7, 90, 7)).toBe(7);
    expect(intInRange(null, 'days', 7, 90, 7)).toBe(7);
    expect(intInRange('', 'days', 7, 90, 7)).toBe(7);
    expectRejected(() => intInRange('abc', 'days', 7, 90, 7));
  });

  it('requires the value when there is no fallback', () => {
    expectRejected(() => intInRange(undefined, 'days', 7, 90));
    expectRejected(() => intInRange(null, 'days', 7, 90));
    expectRejected(() => intInRange('', 'days', 7, 90));
  });
});

describe('localDateParam', () => {
  it('accepts real calendar dates', () => {
    expect(localDateParam('2026-11-27', 'localDate')).toBe('2026-11-27');
    expect(localDateParam('2028-02-29', 'localDate')).toBe('2028-02-29');
    expect(localDateParam('2026-12-31', 'localDate')).toBe('2026-12-31');
  });

  it.each([
    ['29 February of a common year', '2026-02-29'],
    ['month 13', '2026-13-01'],
    ['month 00', '2026-00-10'],
    ['31 April', '2026-04-31'],
    ['day 00', '2026-05-00'],
    ['missing zero padding', '2026-1-5'],
    ['a two-digit year', '26-11-27'],
    ['slashes', '2026/11/27'],
    ['a timestamp', '2026-11-27T00:00:00Z'],
    ['a padded string', ' 2026-11-27'],
    ['an empty string', ''],
    ['a number', 20261127],
    ['undefined', undefined],
    ['null', null],
  ])('rejects %s', (_label, value) => {
    expectRejected(() => localDateParam(value, 'localDate'));
  });
});

describe('stringArray', () => {
  it('returns the strings unchanged', () => {
    expect(stringArray(['abandon', ' ice cream '], 'wordKeys', 500)).toEqual([
      'abandon',
      ' ice cream ',
    ]);
    expect(stringArray([], 'wordKeys', 500)).toEqual([]);
  });

  it('accepts exactly maxItems and rejects one more', () => {
    expect(stringArray(['a', 'b', 'c'], 'wordKeys', 3)).toHaveLength(3);
    expectRejected(() => stringArray(['a', 'b', 'c', 'd'], 'wordKeys', 3));
  });

  it('rejects non-arrays and arrays with other values', () => {
    expectRejected(() => stringArray(undefined, 'wordKeys', 3));
    expectRejected(() => stringArray('abandon', 'wordKeys', 3));
    expectRejected(() => stringArray({ 0: 'a', length: 1 }, 'wordKeys', 3));
    expectRejected(() => stringArray(['a', 1], 'wordKeys', 3));
    expectRejected(() => stringArray(['a', null], 'wordKeys', 3));
  });
});
