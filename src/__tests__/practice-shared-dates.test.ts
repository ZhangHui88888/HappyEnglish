import { afterEach, describe, expect, it, vi } from 'vitest';
import { readLocalJson, writeLocalJson } from 'src/utils/local-preferences';
import { addDays, daysBetween, toLocalDate } from 'src/utils/practice-dates';

describe('toLocalDate', () => {
  it('formats the calendar day of the local time zone', () => {
    expect(toLocalDate(new Date(2026, 0, 5, 23, 59, 59))).toBe('2026-01-05');
    expect(toLocalDate(new Date(2026, 10, 27, 0, 0, 0))).toBe('2026-11-27');
    expect(toLocalDate(new Date(2026, 11, 31, 12))).toBe('2026-12-31');
  });

  it('pads years below 1000', () => {
    const date = new Date(2000, 5, 9);
    date.setFullYear(987);
    expect(toLocalDate(date)).toBe('0987-06-09');
  });

  it('uses the current time by default', () => {
    const now = new Date();
    const today = toLocalDate();
    // The two reads can straddle midnight; accept either day.
    expect([toLocalDate(now), toLocalDate(new Date())]).toContain(today);
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('rejects an invalid date', () => {
    expect(() => toLocalDate(new Date(Number.NaN))).toThrow(RangeError);
  });
});

describe('addDays', () => {
  it('moves forward and backward across months and years', () => {
    expect(addDays('2026-11-27', 5)).toBe('2026-12-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2026-11-27', 0)).toBe('2026-11-27');
    expect(addDays('2026-11-27', 365)).toBe('2027-11-27');
  });

  it('knows leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2100-02-28', 1)).toBe('2100-03-01');
  });

  it('is not affected by daylight saving changes', () => {
    // 2026-03-29 and 2026-10-25 are the European clock changes, 03-08 / 11-01 the US ones.
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(addDays('2026-11-02', -2)).toBe('2026-10-31');
  });

  it('ignores a fraction of a day', () => {
    expect(addDays('2026-01-01', 1.9)).toBe('2026-01-02');
    expect(addDays('2026-01-01', -1.9)).toBe('2025-12-31');
  });

  it('rejects anything that is not a real YYYY-MM-DD date', () => {
    for (const value of ['', 'abc', '2026-1-5', '2026-02-30', '2026-13-01', '2026-00-10']) {
      expect(() => addDays(value, 1), value).toThrow(RangeError);
    }
    expect(() => addDays('2026-11-27T00:00:00.000Z', 1)).toThrow(RangeError);
    expect(() => addDays(' 2026-11-27', 1)).toThrow(RangeError);
    expect(() => addDays('0NaN-NaN-NaN', 1)).toThrow(RangeError);
  });

  it('rejects a day count that is not a number', () => {
    expect(() => addDays('2026-11-27', Number.NaN)).toThrow(RangeError);
    expect(() => addDays('2026-11-27', Infinity)).toThrow(RangeError);
  });
});

describe('daysBetween', () => {
  it('counts whole days from the first date to the second', () => {
    expect(daysBetween('2026-11-27', '2026-12-02')).toBe(5);
    expect(daysBetween('2026-12-02', '2026-11-27')).toBe(-5);
    expect(daysBetween('2026-11-27', '2026-11-27')).toBe(0);
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365);
    expect(daysBetween('2028-01-01', '2029-01-01')).toBe(366);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
  });

  it('is the inverse of addDays', () => {
    for (const days of [-400, -1, 0, 1, 59, 400]) {
      expect(daysBetween('2026-11-27', addDays('2026-11-27', days))).toBe(days);
    }
  });

  it('rejects invalid dates', () => {
    expect(() => daysBetween('2026-11-27', 'tomorrow')).toThrow(RangeError);
    expect(() => daysBetween('2026-02-31', '2026-11-27')).toThrow(RangeError);
  });
});

describe('local preferences', () => {
  const key = 'happyenglish-test-preferences';

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads null when nothing is stored', () => {
    expect(readLocalJson(key)).toBeNull();
  });

  it('round-trips JSON values', () => {
    expect(
      writeLocalJson(key, { volume: 0.5, shortcuts: { 'word.replay': 'Tab' }, list: [1] }),
    ).toBe(true);
    expect(readLocalJson(key)).toEqual({
      volume: 0.5,
      shortcuts: { 'word.replay': 'Tab' },
      list: [1],
    });
    expect(localStorage.getItem(key)).toBe(
      '{"volume":0.5,"shortcuts":{"word.replay":"Tab"},"list":[1]}',
    );

    expect(writeLocalJson(key, false)).toBe(true);
    expect(readLocalJson(key)).toBe(false);
    expect(writeLocalJson(key, null)).toBe(true);
    expect(readLocalJson(key)).toBeNull();
  });

  it('reads null for a value that is not JSON', () => {
    localStorage.setItem(key, '{oops');
    expect(readLocalJson(key)).toBeNull();
  });

  it('removes the key when asked to store undefined', () => {
    writeLocalJson(key, { a: 1 });
    expect(writeLocalJson(key, undefined)).toBe(true);
    expect(localStorage.getItem(key)).toBeNull();
    expect(readLocalJson(key)).toBeNull();
  });

  it('reports false for a value that cannot be serialised', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(writeLocalJson(key, circular)).toBe(false);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('survives storage that throws', () => {
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
      throw new Error('storage is blocked');
    });
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    expect(readLocalJson(key)).toBeNull();
    expect(writeLocalJson(key, { a: 1 })).toBe(false);
  });

  it('survives a missing localStorage', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined });
    try {
      expect(readLocalJson(key)).toBeNull();
      expect(writeLocalJson(key, { a: 1 })).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', descriptor);
    }
  });
});
