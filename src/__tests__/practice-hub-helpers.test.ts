import { describe, expect, it } from 'vitest';
import type { WordBookSummary } from 'src/models/practice';
import { pickContinueBook } from 'src/pages/practice-page/hub/hub-continue';
import { HUB_ENTRIES, SENTENCE_MISTAKES_PATH } from 'src/pages/practice-page/hub/hub-entries';
import { SPARKLINE_VIEW_BOX, sparkline } from 'src/pages/practice-page/hub/hub-sparkline';
import { makeBookDetail } from './practice-fixtures';

/** A book as `GET /books` lists it (the detail fixture is a summary with chapters). */
function summary(overrides: Partial<WordBookSummary>): WordBookSummary {
  return makeBookDetail(2, overrides);
}

describe('pickContinueBook', () => {
  it('takes the book studied last, wherever it is in the list', () => {
    const books = [
      summary({ id: 1, lastStudiedAt: '2026-11-20T08:00:00.000Z' }),
      summary({ id: 2, inLibrary: false, lastStudiedAt: '2026-11-27T21:30:00.000Z' }),
      summary({ id: 3, kind: 'custom', lastStudiedAt: '2026-11-27T08:00:00+08:00' }),
    ];
    expect(pickContinueBook(books)?.id).toBe(2);
  });

  it('compares moments, not the text of the timestamps', () => {
    const books = [
      summary({ id: 1, lastStudiedAt: '2026-11-27T23:00:00+08:00' }),
      summary({ id: 2, lastStudiedAt: '2026-11-27T16:30:00.000Z' }),
    ];
    expect(pickContinueBook(books)?.id).toBe(2);
  });

  it('falls back to the first library book when nothing was studied', () => {
    const books = [
      summary({ id: 1, inLibrary: false }),
      summary({ id: 2, inLibrary: false, kind: 'custom' }),
      summary({ id: 3, inLibrary: true }),
    ];
    expect(pickContinueBook(books)?.id).toBe(2);
  });

  it('ignores unreadable dates and finds nothing in an empty library', () => {
    expect(pickContinueBook([summary({ id: 1, inLibrary: false, lastStudiedAt: 'soon' })])).toBe(
      undefined,
    );
    expect(pickContinueBook([summary({ id: 4, inLibrary: false })])).toBe(undefined);
    expect(pickContinueBook([])).toBe(undefined);
  });
});

describe('sparkline', () => {
  it('spreads the values over the width with the largest one at the top', () => {
    const shape = sparkline([0, 5, 10]);
    expect(SPARKLINE_VIEW_BOX).toBe('0 0 120 36');
    expect(shape.baseline).toBe(33);
    expect(shape.line).toBe('M3 33L60 18L117 3');
    expect(shape.area).toBe('M3 33L60 18L117 3L117 33L3 33Z');
    expect(shape.last).toEqual({ x: 117, y: 3 });
  });

  it('keeps an empty week on the baseline', () => {
    const shape = sparkline([0, 0, 0, 0, 0, 0, 0]);
    expect(shape.line).toBe('M3 33L22 33L41 33L60 33L79 33L98 33L117 33');
    expect(shape.last).toEqual({ x: 117, y: 33 });
  });

  it('centres a single value, rounds to hundredths and treats negatives as zero', () => {
    expect(sparkline([4]).line).toBe('M60 3');
    expect(sparkline([3, -2, 1]).line).toBe('M3 3L60 33L117 23');
    expect(sparkline([1, 2, 3]).line).toBe('M3 23L60 13L117 3');
    expect(sparkline([7, 3, 2]).line).toBe('M3 3L60 20.14L117 24.43');
  });

  it('draws nothing without values', () => {
    expect(sparkline([])).toEqual({ line: '', area: '', baseline: 33, last: undefined });
  });
});

describe('hub entries', () => {
  it('links every practice area once and the reading word list last', () => {
    expect(HUB_ENTRIES.map((entry) => entry.to)).toEqual([
      '/practice/books',
      '/practice/mistakes',
      '/practice/favorites',
      '/practice/mastery',
      '/practice/listening',
      '/practice/drills',
      '/practice/typing',
      '/practice/plan',
      '/practice/vocab-test',
      '/practice/stories',
      '/practice/stats',
      '/vocabulary',
    ]);
    expect(new Set(HUB_ENTRIES.map((entry) => entry.key)).size).toBe(HUB_ENTRIES.length);
    expect(SENTENCE_MISTAKES_PATH).toBe('/practice/mistakes?tab=sentences');
  });
});
