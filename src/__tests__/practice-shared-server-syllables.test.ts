import { describe, expect, it } from 'vitest';
import { splitSyllables } from '../../server/practice/books/syllables';

const DOT = '·';

function withoutDots(text: string): string {
  return text.split(DOT).join('');
}

describe('splitSyllables', () => {
  it('marks the break points inside a word', () => {
    expect(splitSyllables('committee')).toBe('com·mit·tee');
  });

  it('keeps upper-case letters as they are', () => {
    expect(splitSyllables('Committee')).toBe('Com·mit·tee');
  });

  it('keeps the hyphen of a compound and treats each side separately', () => {
    const result = splitSyllables('short-sighted');
    expect(result.split('-')).toHaveLength(2);
    expect(withoutDots(result)).toBe('short-sighted');
    expect(result).not.toContain(`${DOT}-`);
    expect(result).not.toContain(`-${DOT}`);
  });

  it.each([['cat'], ['an'], ['I'], ['the'], ['CD-ROM'], ['']])(
    'returns %j unchanged because no part has four letters',
    (word) => {
      expect(splitSyllables(word)).toBe(word);
    },
  );

  it('keeps the spaces of a phrase', () => {
    const result = splitSyllables('look forward to');
    expect(withoutDots(result)).toBe('look forward to');
    expect(result.split(' ')).toHaveLength(3);
    expect(result.endsWith(' to')).toBe(true);
    expect(withoutDots(splitSyllables('  two  spaces '))).toBe('  two  spaces ');
  });

  it('never puts a break next to an apostrophe', () => {
    for (const word of ["o'clock", "don't", 'it’s', "mother-in-law's"]) {
      const result = splitSyllables(word);
      expect(withoutDots(result)).toBe(word);
      expect(result).not.toMatch(/['’]·|·['’]/);
    }
  });

  it.each([['i.e.'], ['Mr.'], ['B2B'], ['café'], ['naïve'], ['vis-à-vis']])(
    'leaves %j alone because its parts are not plain letters',
    (word) => {
      expect(splitSyllables(word)).toBe(word);
    },
  );

  it('only ever inserts the separator', () => {
    const words = [
      'abandon',
      'accommodation',
      'take off',
      'well-being',
      'twenty-one',
      '  padded  phrase ',
      'rock ’n’ roll',
      'IELTS',
    ];
    for (const word of words) {
      expect(withoutDots(splitSyllables(word))).toBe(word);
    }
  });

  it('gives the same answer on repeated calls', () => {
    const first = splitSyllables('short-sighted');
    expect(splitSyllables('short-sighted')).toBe(first);
    expect(splitSyllables('committee')).toBe('com·mit·tee');
    expect(splitSyllables('committee')).toBe('com·mit·tee');
  });
});
