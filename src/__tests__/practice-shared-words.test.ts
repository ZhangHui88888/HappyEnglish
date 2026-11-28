import { describe, expect, it } from 'vitest';
import { blankExample, isSingleSpeechWord, toWordKey } from 'src/shared/practice-words';

describe('toWordKey', () => {
  it('lower-cases the text', () => {
    expect(toWordKey('Apple')).toBe('apple');
    expect(toWordKey('IELTS')).toBe('ielts');
  });

  it('applies NFKC before lower-casing', () => {
    expect(toWordKey('ＡＢＣ')).toBe('abc');
    expect(toWordKey('ﬁne')).toBe('fine');
    expect(toWordKey('ice\u00a0cream')).toBe('ice cream');
    // U+210C normalises to "H", which is then lower-cased.
    expect(toWordKey('\u210c')).toBe('h');
  });

  it('turns curly apostrophes into straight ones', () => {
    expect(toWordKey('o’clock')).toBe("o'clock");
    expect(toWordKey('‘tis')).toBe("'tis");
    expect(toWordKey("don't")).toBe("don't");
  });

  it('collapses whitespace runs and trims', () => {
    expect(toWordKey('  give \t\n up  ')).toBe('give up');
    expect(toWordKey('look   forward  to')).toBe('look forward to');
    expect(toWordKey('   ')).toBe('');
  });

  it('keeps hyphens, dots and digits', () => {
    expect(toWordKey('Co-Operate')).toBe('co-operate');
    expect(toWordKey('e.g.')).toBe('e.g.');
    expect(toWordKey('CO2')).toBe('co2');
  });

  it('is idempotent', () => {
    for (const text of ['  O’Clock ', 'ＡＢＣ  def', 'Mother-in-law', 'A  B\tC']) {
      const key = toWordKey(text);
      expect(toWordKey(key)).toBe(key);
    }
  });
});

describe('isSingleSpeechWord', () => {
  it.each(['apple', 'Apple', "don't", 'well-known', "mother-in-law's"])('accepts %s', (text) => {
    expect(isSingleSpeechWord(text)).toBe(true);
  });

  it.each(['give up', 'CO2', 'café', '', ' apple', "'tis", 'e.g.', 'well-', 'o’clock', 'a--b'])(
    'rejects %j',
    (text) => {
      expect(isSingleSpeechWord(text)).toBe(false);
    },
  );
});

describe('blankExample', () => {
  it('blanks the exact inflected form the server matched', () => {
    expect(blankExample('She was running along the river.', 'running')).toBe(
      'She was ___ along the river.',
    );
    expect(blankExample('He took three photos.', 'took')).toBe('He ___ three photos.');
  });

  it('blanks every occurrence, ignoring case', () => {
    expect(blankExample('Light travels fast; the light was bright. LIGHT!', 'light')).toBe(
      '___ travels fast; the ___ was bright. ___!',
    );
  });

  it('only matches whole words', () => {
    expect(blankExample('The cat sat on the category list, concatenated.', 'cat')).toBe(
      'The ___ sat on the category list, concatenated.',
    );
    expect(blankExample('snake_case is not case.', 'case')).toBe('snake_case is not ___.');
    expect(blankExample('Un café; caf is short.', 'caf')).toBe('Un café; ___ is short.');
    expect(blankExample('Room 12 is not room 123.', '12')).toBe('Room ___ is not room 123.');
  });

  it('treats punctuation next to the word as a boundary', () => {
    expect(blankExample("The man's hat belongs to the man.", 'man')).toBe(
      "The ___'s hat belongs to the ___.",
    );
    expect(blankExample('A well-known, well-known author.', 'well-known')).toBe(
      'A ___, ___ author.',
    );
  });

  it('takes regex metacharacters in the match literally', () => {
    expect(blankExample('He moved to the U.S. in May, not to UXSX.', 'U.S.')).toBe(
      'He moved to the ___ in May, not to UXSX.',
    );
    expect(blankExample('She writes C++ and C every day.', 'C++')).toBe(
      'She writes ___ and C every day.',
    );
    expect(blankExample('It costs $5 (approx.) today.', '$5')).toBe(
      'It costs ___ (approx.) today.',
    );
    expect(blankExample('The note said (sic) twice (sic).', '(sic)')).toBe(
      'The note said ___ twice ___.',
    );
    expect(blankExample('Open C:\\temp\\a.txt now.', 'C:\\temp\\a.txt')).toBe('Open ___ now.');
    expect(blankExample('What? Yes [a|b]^2 {x}.', '[a|b]^2')).toBe('What? Yes ___ {x}.');
    expect(blankExample('What? Yes.', 'What?')).toBe('___ Yes.');
  });

  it('accepts straight and curly apostrophes for each other', () => {
    expect(blankExample('It is five o’clock.', "o'clock")).toBe('It is five ___.');
    expect(blankExample("It is five o'clock.", 'o’clock')).toBe('It is five ___.');
  });

  it('lets a space in the match cover any whitespace run', () => {
    expect(blankExample('They gave  up\nearly and gave up.', 'gave up')).toBe(
      'They ___\nearly and ___.',
    );
  });

  it('returns the sentence unchanged when there is nothing to blank', () => {
    expect(blankExample('Nothing to see here.', 'absent')).toBe('Nothing to see here.');
    expect(blankExample('Nothing to see here.', '')).toBe('Nothing to see here.');
    expect(blankExample('Nothing to see here.', '   ')).toBe('Nothing to see here.');
  });
});
