import { afterEach, describe, expect, it } from 'vitest';
import {
  CUSTOM_TYPING_STORAGE_KEY,
  customTypingEntries,
  readCustomTypingText,
  writeCustomTypingText,
} from 'src/services/practice/typing/custom-words';
import { CAPTURE_SENTINEL, diffInput } from 'src/services/practice/typing/input-diff';
import { keyHintFor, US_KEYBOARD_ROWS } from 'src/services/practice/typing/typing-keyboard';
import { parseTypingTarget, typingRunKey } from 'src/services/practice/typing/typing-target';
import {
  gameWordsFromEntries,
  gameWordsFromSentences,
  normalizeTypedInput,
  toTypeableText,
  TYPING_TEXT_LIMITS,
  typingTextOf,
} from 'src/services/practice/typing/typing-text';

const NBSP = String.fromCharCode(0xa0);
const REPLACEMENT = String.fromCharCode(0xfffd);

describe('typeable text', () => {
  it('reduces any text to characters a US keyboard types', () => {
    expect(toTypeableText(`  Café “naïve” — it’s…${NBSP}ok  `)).toBe(`Cafe "naive" - it's... ok`);
    expect(toTypeableText('你好 world\n\tagain')).toBe('world again');
    expect(toTypeableText('全角')).toBe('');
  });

  it('reads keyboard quotes, dashes and accents as the plain characters', () => {
    expect(normalizeTypedInput('it’s “ok” – é')).toBe(`it's "ok" - e`);
    expect(normalizeTypedInput(`a${NBSP}b`)).toBe('a b');
    expect(normalizeTypedInput('你😀')).toBe(REPLACEMENT + REPLACEMENT);
  });

  it('joins whole entries up to the run length', () => {
    expect(typingTextOf(['apple', ' river ', '', 'bright'])).toEqual({
      text: 'apple river bright',
      shortened: false,
    });
    expect(typingTextOf(['aaaa', 'bbbb', 'cccc'], 10)).toEqual({
      text: 'aaaa bbbb',
      shortened: true,
    });
  });

  it('cuts one over-long part at a word boundary', () => {
    expect(typingTextOf(['one two three four'], 12)).toEqual({ text: 'one two', shortened: true });
    expect(typingTextOf(['abcdefghijklmnop'], 5)).toEqual({ text: 'abcde', shortened: true });
  });

  it('keeps a long passage within the default run length', () => {
    const sentence = 'The river runs quietly past the old market every morning.';
    const result = typingTextOf(Array.from({ length: 60 }, () => sentence));
    expect(result.shortened).toBe(true);
    expect(result.text.length).toBeLessThanOrEqual(TYPING_TEXT_LIMITS.runLength);
    expect(result.text.endsWith('morning.')).toBe(true);
  });
});

describe('game words', () => {
  it('lets short entries fall whole and splits long ones into words', () => {
    expect(
      gameWordsFromEntries(['apple', 'take off', 'Apple', 'an extraordinarily long entry', '']),
    ).toEqual(['apple', 'take off', 'an', 'extraordinarily', 'long', 'entry']);
  });

  it('takes the words of three letters or more from sentences, without repeats', () => {
    expect(gameWordsFromSentences(['I saw a red fox.', 'The fox ran; it’s fast!'])).toEqual([
      'saw',
      'red',
      'fox',
      'The',
      'ran',
      "it's",
      'fast',
    ]);
  });
});

describe('custom words', () => {
  afterEach(() => {
    window.sessionStorage.clear();
  });

  it('keeps the English part of each line', () => {
    expect(customTypingEntries('apple\t苹果\n  river 河流 \n\n take off 起飞\r\nlook up')).toEqual([
      'apple',
      'river',
      'take off',
      'look up',
    ]);
  });

  it('keeps the text in sessionStorage for the session view', () => {
    expect(readCustomTypingText()).toBe('');
    expect(writeCustomTypingText('apple\nriver')).toBe(true);
    expect(window.sessionStorage.getItem(CUSTOM_TYPING_STORAGE_KEY)).toBe('apple\nriver');
    expect(readCustomTypingText()).toBe('apple\nriver');
    writeCustomTypingText('');
    expect(window.sessionStorage.getItem(CUSTOM_TYPING_STORAGE_KEY)).toBeNull();
  });
});

describe('typing target', () => {
  it('reads the session URL of every source', () => {
    expect(parseTypingTarget({ source: 'errors', mode: 'game' })).toEqual({
      source: 'errors',
      mode: 'game',
    });
    expect(
      parseTypingTarget({ source: 'chapter', mode: 'normal', book: '7', chapter: '70' }),
    ).toEqual({
      source: 'chapter',
      mode: 'normal',
      bookId: 7,
      chapterId: 70,
    });
    expect(parseTypingTarget({ source: 'material', material: ['12'] })).toEqual({
      source: 'material',
      mode: 'normal',
      materialId: 12,
    });
  });

  it('rejects incomplete links', () => {
    expect(parseTypingTarget({})).toBeUndefined();
    expect(parseTypingTarget({ source: 'chapter', mode: 'normal', book: '7' })).toBeUndefined();
    expect(parseTypingTarget({ source: 'material', material: '0' })).toBeUndefined();
    expect(parseTypingTarget({ source: 'errors', mode: 'arcade' })).toBeUndefined();
    expect(parseTypingTarget({ source: 'custom', book: 'x1' })).toEqual({
      source: 'custom',
      mode: 'normal',
    });
  });

  it('gives every run its own registry key', () => {
    expect(typingRunKey({ source: 'chapter', mode: 'game', bookId: 7, chapterId: 70 })).toBe(
      'typing:chapter:game:7:70:',
    );
    expect(typingRunKey({ source: 'errors', mode: 'normal' })).toBe('typing:errors:normal:::');
  });
});

describe('on-screen keyboard', () => {
  it('has rows of equal width', () => {
    const widths = US_KEYBOARD_ROWS.slice(0, 4).map((row) =>
      row.reduce((sum, key) => sum + key.width, 0),
    );
    expect(widths).toEqual([15, 15, 15, 15]);
  });

  it('shows the key of the next character and the Shift of the other hand', () => {
    expect(keyHintFor('a')).toEqual({ keyId: 'KeyA', shiftId: null });
    expect(keyHintFor('A')).toEqual({ keyId: 'KeyA', shiftId: 'ShiftRight' });
    expect(keyHintFor('P')).toEqual({ keyId: 'KeyP', shiftId: 'ShiftLeft' });
    expect(keyHintFor('!')).toEqual({ keyId: 'Digit1', shiftId: 'ShiftRight' });
    expect(keyHintFor('"')).toEqual({ keyId: 'Quote', shiftId: 'ShiftLeft' });
    expect(keyHintFor(' ')).toEqual({ keyId: 'Space', shiftId: null });
    expect(keyHintFor('é')).toBeNull();
    expect(keyHintFor(undefined)).toBeNull();
  });
});

describe('capture input diff', () => {
  it('finds what was typed or erased since the last value', () => {
    expect(diffInput(CAPTURE_SENTINEL, ' a')).toEqual({ removed: 0, added: 'a' });
    expect(diffInput(CAPTURE_SENTINEL, '')).toEqual({ removed: 1, added: '' });
    expect(diffInput(' teh', ' the')).toEqual({ removed: 2, added: 'he' });
    expect(diffInput(' he', ' hel')).toEqual({ removed: 0, added: 'l' });
  });
});
