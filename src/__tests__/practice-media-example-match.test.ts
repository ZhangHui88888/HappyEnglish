import { describe, expect, it } from 'vitest';
import {
  escapeRegexLiteral,
  findWholeWordMatch,
  harvestPattern,
  wordVariants,
} from '../../server/practice/media/example-match';

describe('escapeRegexLiteral', () => {
  it('escapes every regex metacharacter of SPEC 6.5', () => {
    expect(escapeRegexLiteral('.*+?^${}()|[]\\')).toBe(
      '\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\',
    );
  });

  it('leaves letters, apostrophes, hyphens and spaces alone', () => {
    expect(escapeRegexLiteral("o'clock well-known give up")).toBe("o'clock well-known give up");
  });
});

describe('wordVariants', () => {
  it('keeps each spelling once ignoring case, longest first, ties alphabetical', () => {
    expect(wordVariants(['look', 'Look', 'looked', 'looks', 'looking', 'looked'])).toEqual([
      'looking',
      'looked',
      'looks',
      'look',
    ]);
  });

  it('trims spellings and drops empty ones', () => {
    expect(wordVariants(['  meeting ', 'meeting', '', '   ', 'meetings'])).toEqual([
      'meetings',
      'meeting',
    ]);
  });

  it('keeps the first spelling of a case-insensitive duplicate', () => {
    expect(wordVariants(['Future', 'future'])).toEqual(['Future']);
  });
});

describe('harvestPattern', () => {
  it('builds the PostgreSQL whole-word alternation with a non-capturing group', () => {
    expect(harvestPattern(['looking', 'looked', 'look'])).toBe('\\m(?:looking|looked|look)\\M');
  });

  it('escapes each variant', () => {
    expect(harvestPattern(['e.g.', 'c++'])).toBe('\\m(?:e\\.g\\.|c\\+\\+)\\M');
  });

  it('keeps phrases as one alternative', () => {
    expect(harvestPattern(['give up'])).toBe('\\m(?:give up)\\M');
  });
});

describe('findWholeWordMatch', () => {
  it('returns the hit exactly as written in the sentence', () => {
    expect(findWholeWordMatch('Future Technology is here.', ['future'])).toBe('Future');
  });

  it('returns the earliest hit among all variants', () => {
    expect(findWholeWordMatch('He looked and then looks again.', ['look', 'looks', 'looked'])).toBe(
      'looked',
    );
  });

  it('only matches whole words', () => {
    expect(findWholeWordMatch('A category of cats.', ['cat'])).toBeUndefined();
    expect(findWholeWordMatch('A category of cats, and a cat.', ['cat'])).toBe('cat');
    expect(findWholeWordMatch('Bookkeeping is booking.', ['book', 'booking'])).toBe('booking');
  });

  it('prefers the longer variant that starts at the same position', () => {
    expect(findWholeWordMatch('Give up now.', ['give', 'give up'])).toBe('Give up');
  });

  it('treats straight and curly apostrophes as the same character', () => {
    expect(findWholeWordMatch('It’s five o’clock.', ["o'clock"])).toBe('o’clock');
    expect(findWholeWordMatch("Don't move.", ['don’t'])).toBe("Don't");
  });

  it('matches variants with punctuation at their edges', () => {
    expect(findWholeWordMatch('I code in C++ daily.', ['C++'])).toBe('C++');
    expect(findWholeWordMatch('Ask Mr. Smith.', ['mr.'])).toBe('Mr.');
  });

  it('takes regex syntax literally', () => {
    expect(findWholeWordMatch('axb', ['a.b'])).toBeUndefined();
    expect(findWholeWordMatch('Use (sic) here.', ['(sic)'])).toBe('(sic)');
  });

  it('treats letters of other scripts as word characters', () => {
    expect(findWholeWordMatch('café', ['caf'])).toBeUndefined();
    expect(findWholeWordMatch('Un café, s’il vous plaît.', ['café'])).toBe('café');
  });

  it('returns undefined without variants or without a hit', () => {
    expect(findWholeWordMatch('Anything at all.', [])).toBeUndefined();
    expect(findWholeWordMatch('Anything at all.', ['', '  '])).toBeUndefined();
    expect(findWholeWordMatch('Anything at all.', ['nothing'])).toBeUndefined();
  });
});
