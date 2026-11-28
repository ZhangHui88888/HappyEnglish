import { describe, expect, it } from 'vitest';
import type { DiffToken } from 'src/models/practice-listening';
import { diffSentence, materialNames, sentenceTokens } from 'src/shared/sentence-diff';

/** Sentences of a translated novel chapter, as the listening material stores them. */
const CHAPTER = [
  'A bead of cold sweat slid down Jiang Chen’s forehead.',
  'He swallowed with difficulty as he stared at the weapon swaying before him.',
  'At least a 36D…',
  '“Name?” The busty woman in a black leather jacket and old, faded jeans swept a hand through her slightly disheveled long hair.',
  '“Jiang Chen…” Jiang Chen swallowed and honestly gave his name.',
  'The beauty arched an eyebrow. “What kind of sissy name is that?”',
  'I’m from the north.',
  'Shanghai? This was Shanghai?',
  '“This can of… Co-la—where did you get it?”',
];
const NAMES = materialNames(CHAPTER);

/** Compact view of a diff: `status:text`, and `wrong:typed>expected`. */
function view(tokens: DiffToken[]): string[] {
  return tokens.map((token) =>
    token.status === 'wrong'
      ? `wrong:${token.text}>${token.expected ?? ''}`
      : `${token.status}:${token.text}`,
  );
}

function countOf(tokens: DiffToken[], status: DiffToken['status']): number {
  return tokens.filter((token) => token.status === status).length;
}

describe('sentenceTokens', () => {
  it('splits words and keeps contractions with a straight apostrophe', () => {
    expect(sentenceTokens(CHAPTER[0]!)).toEqual([
      'A',
      'bead',
      'of',
      'cold',
      'sweat',
      'slid',
      'down',
      'Jiang',
      "Chen's",
      'forehead',
    ]);
    expect(sentenceTokens('I’m sure it’s ‘fine’')).toEqual(["I'm", 'sure', "it's", 'fine']);
  });

  it('separates at hyphens, dashes and every other punctuation mark', () => {
    expect(sentenceTokens(CHAPTER[8]!)).toEqual([
      'This',
      'can',
      'of',
      'Co',
      'la',
      'where',
      'did',
      'you',
      'get',
      'it',
    ]);
    expect(sentenceTokens('a well-known man')).toEqual(['a', 'well', 'known', 'man']);
    expect(sentenceTokens("rock 'n' roll, the students' books")).toEqual([
      'rock',
      'n',
      'roll',
      'the',
      'students',
      'books',
    ]);
  });

  it('reads numbers with decimal and thousands separators as one token', () => {
    expect(sentenceTokens('It cost $3.50, not 1,000 yuan.')).toEqual([
      'It',
      'cost',
      '3.50',
      'not',
      '1,000',
      'yuan',
    ]);
    expect(sentenceTokens(CHAPTER[2]!)).toEqual(['At', 'least', 'a', '36', 'D']);
  });

  it('keeps ordinal, decade and clock suffixes on their number', () => {
    expect(sentenceTokens('He came 2nd in the 1990s, at 7 p.m. or 7PM, not 2stars.')).toEqual([
      'He',
      'came',
      '2nd',
      'in',
      'the',
      '1990s',
      'at',
      '7pm',
      'or',
      '7pm',
      'not',
      '2',
      'stars',
    ]);
    expect(sentenceTokens('On the 21st or the 4TH, at 9 a. m.')).toEqual([
      'On',
      'the',
      '21st',
      'or',
      'the',
      '4TH',
      'at',
      '9am',
    ]);
  });

  it('folds accents and full-width letters to ASCII', () => {
    expect(sentenceTokens('Café naïve décor')).toEqual(['Cafe', 'naive', 'decor']);
    expect(sentenceTokens('ｈｅｌｌｏ　ｗｏｒｌｄ')).toEqual(['hello', 'world']);
  });

  it('returns nothing for text without letters or digits', () => {
    expect(sentenceTokens('……！？——')).toEqual([]);
    expect(sentenceTokens('')).toEqual([]);
  });
});

describe('materialNames', () => {
  it('finds tokens that are always capitalised and occur inside a sentence', () => {
    expect([...NAMES].sort()).toEqual(['chen', 'jiang', 'shanghai']);
  });

  it('knows a name without its possessive and never takes a single letter for one', () => {
    const names = materialNames([
      'Then Jiao’s phone rang.',
      'At least a 36D…',
      'She met J. K. Rowling, and Rowling smiled.',
    ]);
    expect([...names].sort()).toEqual(['jiao', 'rowling']);
  });

  it('does not take the word after a clock time for a name', () => {
    expect(materialNames(['We met at 7 p.m. Then he left.', 'Then it rained.']).size).toBe(0);
  });

  it('ignores words capitalised only at the start of a sentence, also after a quote', () => {
    expect(NAMES.has('the')).toBe(false);
    expect(NAMES.has('what')).toBe(false);
    expect(NAMES.has('this')).toBe(false);
    expect(materialNames(['Then he left. Then she came back.']).size).toBe(0);
  });

  it('ignores a word that also occurs in lower case', () => {
    expect(materialNames(['The Beauty smiled.', 'Her beauty was rare.']).has('beauty')).toBe(false);
  });

  it('never treats I, its contractions or the given abbreviations as names', () => {
    const names = materialNames(['Yes, I think I can.', 'Then I’m off, Mr. Smith said.']);
    expect([...names]).toEqual(['smith']);
  });

  it('counts the word after a title as inside the sentence', () => {
    expect([...materialNames(['Mr. Smith arrived. Mrs. Brown waved.'])].sort()).toEqual([
      'brown',
      'smith',
    ]);
  });
});

describe('diffSentence', () => {
  it('matches case- and punctuation-insensitively', () => {
    const diff = diffSentence(
      CHAPTER[1]!,
      'he swallowed with difficulty as he stared at the weapon swaying before him',
    );
    expect(countOf(diff.tokens, 'match')).toBe(13);
    expect(diff).toMatchObject({ matched: 13, total: 13, accuracy: 1 });
  });

  it('shows names as given, absorbs their misspellings and does not count them', () => {
    const diff = diffSentence(
      CHAPTER[0]!,
      'a bead of cold sweat slid down jang chens forehead',
      NAMES,
    );
    expect(view(diff.tokens)).toEqual([
      'match:A',
      'match:bead',
      'match:of',
      'match:cold',
      'match:sweat',
      'match:slid',
      'match:down',
      'given:Jiang',
      "given:Chen's",
      'match:forehead',
    ]);
    expect(diff).toMatchObject({ matched: 8, total: 8, accuracy: 1 });
  });

  it('keeps a correctly typed name given rather than matched', () => {
    const diff = diffSentence(CHAPTER[7]!, 'shanghai this was shanghai', NAMES);
    expect(view(diff.tokens)).toEqual([
      'given:Shanghai',
      'match:This',
      'match:was',
      'given:Shanghai',
    ]);
    expect(diff.accuracy).toBe(1);
  });

  it('reports a wrong word with the expected one, a missing word and an extra word', () => {
    const reference = 'He stared at the weapon.';
    expect(view(diffSentence(reference, 'he stared at the Weapons').tokens)).toEqual([
      'match:He',
      'match:stared',
      'match:at',
      'match:the',
      'wrong:Weapons>weapon',
    ]);
    const missing = diffSentence(reference, 'he stared at weapon');
    expect(view(missing.tokens)).toContain('missing:the');
    expect(missing).toMatchObject({ matched: 4, total: 5, accuracy: 0.8 });
    const extra = diffSentence(reference, 'he stared right at the weapon');
    expect(view(extra.tokens)).toEqual([
      'match:He',
      'match:stared',
      'extra:right',
      'match:at',
      'match:the',
      'match:weapon',
    ]);
    expect(extra.accuracy).toBe(1);
  });

  it('treats curly and straight apostrophes alike and keeps contractions strict', () => {
    expect(diffSentence(CHAPTER[6]!, "I'm from the north").accuracy).toBe(1);
    expect(diffSentence('Don’t move.', 'don’t move').accuracy).toBe(1);
    const diff = diffSentence(CHAPTER[6]!, 'Im from the north');
    expect(view(diff.tokens)[0]).toBe("wrong:Im>I'm");
    expect(diff.accuracy).toBe(0.75);
  });

  it('compares hyphenated words part by part, pairing the earliest part of a gap', () => {
    const diff = diffSentence(CHAPTER[8]!, 'this can of cola where did you get it', NAMES);
    expect(view(diff.tokens).slice(2, 6)).toEqual([
      'match:of',
      'wrong:cola>Co',
      'missing:la',
      'match:where',
    ]);
    expect(diff).toMatchObject({ matched: 8, total: 10, accuracy: 0.8 });
  });

  it('gives ordinals, decades and clock times as one number token', () => {
    const floor = diffSentence('He lives on the 3rd floor.', 'he lives on the third floor');
    expect(view(floor.tokens)).toContain('given:3rd');
    expect(floor).toMatchObject({ matched: 5, total: 5, accuracy: 1 });
    expect(diffSentence('She came 2nd.', 'she came second').accuracy).toBe(1);
    expect(
      diffSentence('It was popular in the 1990s.', 'it was popular in the nineties').accuracy,
    ).toBe(1);
    expect(diffSentence('We met at 7 p.m.', 'we met at 7pm')).toMatchObject({
      total: 3,
      accuracy: 1,
    });
    expect(diffSentence('We met at 7pm.', 'we met at 7 p.m.').accuracy).toBe(1);
  });

  it('gives a name with a possessive', () => {
    const diff = diffSentence(
      'Then Chen’s phone rang.',
      'then chens phone rang',
      new Set(['chen']),
    );
    expect(view(diff.tokens)).toEqual(['match:Then', "given:Chen's", 'match:phone', 'match:rang']);
    expect(diff.accuracy).toBe(1);
  });

  it('gives numbers and abbreviations and leaves them out of the total', () => {
    const money = diffSentence('It cost $3.50, not 1,000 yuan.', 'it cost 3.5 not 1000 yuan');
    expect(view(money.tokens)).toEqual([
      'match:It',
      'match:cost',
      'given:3.50',
      'match:not',
      'given:1,000',
      'match:yuan',
    ]);
    expect(money).toMatchObject({ matched: 4, total: 4, accuracy: 1 });
    const titles = diffSentence(
      'Mr. Smith met Dr. Brown at St. Mary’s, etc.',
      "smith met brown at mary's",
    );
    expect(
      titles.tokens.filter((token) => token.status === 'given').map((token) => token.text),
    ).toEqual(['Mr', 'Dr', 'St', 'etc']);
    expect(titles).toMatchObject({ matched: 5, total: 5, accuracy: 1 });
  });

  it('scores a completely wrong input as zero, pairing the words in reading order', () => {
    const diff = diffSentence('He swallowed with difficulty.', 'banana apple orange');
    expect(view(diff.tokens)).toEqual([
      'wrong:banana>He',
      'wrong:apple>swallowed',
      'wrong:orange>with',
      'missing:difficulty',
    ]);
    expect(diff).toMatchObject({ matched: 0, total: 4, accuracy: 0 });
  });

  it('pairs as many words as possible before looking at spelling similarity', () => {
    // "apple" is closer to "swallowed" than "banana" is to anything, but three
    // substitutions read better than two plus a missing and an extra word.
    const diff = diffSentence('He swallowed with difficulty.', 'banana apple orange');
    expect(countOf(diff.tokens, 'extra')).toBe(0);
    expect(countOf(diff.tokens, 'wrong')).toBe(3);
  });

  it('handles a long input against a long reference', () => {
    const reference = CHAPTER[3]!.repeat(2);
    const input = `${CHAPTER[3]!} ${'blah '.repeat(150)}`;
    const diff = diffSentence(reference, input, NAMES);
    expect(diff.total).toBe(sentenceTokens(reference).length);
    expect(diff.matched).toBe(sentenceTokens(CHAPTER[3]!).length);
    expect(diff.tokens.filter((token) => token.status !== 'extra')).toHaveLength(diff.total);
  });

  it('marks every counted word missing for an empty input', () => {
    const diff = diffSentence(CHAPTER[0]!, '', NAMES);
    expect(countOf(diff.tokens, 'missing')).toBe(8);
    expect(countOf(diff.tokens, 'given')).toBe(2);
    expect(diff).toMatchObject({ matched: 0, total: 8, accuracy: 0 });
  });

  it('gives accuracy 1 when nothing is counted', () => {
    const names = new Set(['jiang', 'chen']);
    expect(diffSentence('Jiang Chen!', '', names)).toEqual({
      tokens: [
        { text: 'Jiang', status: 'given' },
        { text: 'Chen', status: 'given' },
      ],
      matched: 0,
      total: 0,
      accuracy: 1,
    });
    expect(diffSentence('……', 'anything').accuracy).toBe(1);
  });

  it('prefers matching a counted word over matching a given one', () => {
    const diff = diffSentence('Jiang left.', 'left jiang', new Set(['jiang']));
    expect(view(diff.tokens)).toEqual(['given:Jiang', 'match:left', 'extra:jiang']);
    expect(diff.accuracy).toBe(1);
  });

  it('pairs a misspelling with the most similar reference word of its gap', () => {
    const diff = diffSentence('Jiang quickly left.', 'quikly left', new Set(['jiang']));
    expect(view(diff.tokens)).toEqual(['given:Jiang', 'wrong:quikly>quickly', 'match:left']);
    expect(diff).toMatchObject({ matched: 1, total: 2, accuracy: 0.5 });
  });

  it('aligns repeated words in reading order', () => {
    const diff = diffSentence('the cat saw the dog', 'the dog');
    expect(view(diff.tokens)).toEqual([
      'match:the',
      'missing:cat',
      'missing:saw',
      'missing:the',
      'match:dog',
    ]);
    expect(diff.accuracy).toBe(0.4);
  });

  it('counts a name as a normal word when no names are given', () => {
    const diff = diffSentence('Jiang Chen swallowed.', 'jiang chen swallowed');
    expect(diff).toMatchObject({ matched: 3, total: 3, accuracy: 1 });
    expect(diff.tokens.map((token) => token.status)).toEqual(['match', 'match', 'match']);
  });

  it('only puts `expected` on wrong tokens', () => {
    const diff = diffSentence('He stared at the weapon.', 'she stared the weapons now');
    for (const token of diff.tokens) {
      expect('expected' in token).toBe(token.status === 'wrong');
    }
  });
});
