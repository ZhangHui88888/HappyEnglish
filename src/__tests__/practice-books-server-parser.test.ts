import { describe, expect, it } from 'vitest';
import { layoutBlocks, layoutMerged } from '../../server/practice/books/book-layout';
import { seededShuffle } from '../../server/practice/books/seeded-random';
import {
  parseWordLine,
  parseWordList,
  type ParsedBlock,
} from '../../server/practice/books/word-list-parser';

describe('parseWordLine', () => {
  it.each([
    ['abandon\t放弃', 'abandon', '放弃'],
    ['abandon 放弃', 'abandon', '放弃'],
    ['abandon放弃', 'abandon', '放弃'],
    ['abandon vt. 放弃', 'abandon', 'vt. 放弃'],
    ['record n./v. 记录', 'record', 'n./v. 记录'],
    ['record n.&v. 记录', 'record', 'n.&v. 记录'],
    ['abandon v.\t放弃', 'abandon', 'v. 放弃'],
    ['look forward to v. 期待', 'look forward to', 'v. 期待'],
    ['a 一个', 'a', '一个'],
    ['U.S. 美国', 'U.S.', '美国'],
    ['a.m. 上午', 'a.m.', '上午'],
    ['MP3 播放器', 'MP3', '播放器'],
    ['well-known adj. 著名的', 'well-known', 'adj. 著名的'],
  ])('splits %j into word and meaning', (line, headword, meaning) => {
    expect(parseWordLine(line)).toEqual({ headword, meaning });
  });

  it.each([
    ['1. abandon 放弃'],
    ['1.abandon 放弃'],
    ['12) abandon 放弃'],
    ['(3) abandon 放弃'],
    ['[4] abandon 放弃'],
    ['5、abandon 放弃'],
    ['１．abandon 放弃'],
    ['① abandon 放弃'],
    ['①abandon 放弃'],
    ['一、abandon 放弃'],
    ['- abandon 放弃'],
    ['* abandon 放弃'],
    ['• abandon 放弃'],
    ['★ abandon 放弃'],
    ['  abandon   放弃  '],
  ])('strips the numbering or bullet of %j', (line) => {
    expect(parseWordLine(line)).toEqual({ headword: 'abandon', meaning: '放弃' });
  });

  it.each([
    ['abandon /əˈbændən/ 放弃', '放弃'],
    ["abandon [ə'bændən] vt. 放弃", 'vt. 放弃'],
    ['abandon[əˈbændən]放弃', '放弃'],
    ['abandon\t/əˈbændən/\tvt. 放弃', 'vt. 放弃'],
  ])('drops the phonetic of %j', (line, meaning) => {
    expect(parseWordLine(line)).toEqual({ headword: 'abandon', meaning });
  });

  it('keeps bracketed Chinese and slash-separated meanings', () => {
    expect(parseWordLine('ice cream [化] 冰淇淋')).toEqual({
      headword: 'ice cream',
      meaning: '[化] 冰淇淋',
    });
    expect(parseWordLine('quit 放弃/离开/退出')).toEqual({
      headword: 'quit',
      meaning: '放弃/离开/退出',
    });
  });

  it('normalises curly apostrophes and full-width characters of the word', () => {
    expect(parseWordLine('don’t 不要')).toEqual({ headword: "don't", meaning: '不要' });
    expect(parseWordLine('‘cause 因为')).toEqual({ headword: 'cause', meaning: '因为' });
    expect(parseWordLine('ａｐｐｌｅ　苹果')).toEqual({ headword: 'apple', meaning: '苹果' });
    expect(parseWordLine('look　forward  to\t期待')).toEqual({
      headword: 'look forward to',
      meaning: '期待',
    });
  });

  it('accepts meanings in other CJK scripts and words without a meaning', () => {
    expect(parseWordLine('apple りんご')).toEqual({ headword: 'apple', meaning: 'りんご' });
    expect(parseWordLine('apple 사과')).toEqual({ headword: 'apple', meaning: '사과' });
    expect(parseWordLine('apple（苹果）')).toEqual({ headword: 'apple', meaning: '（苹果）' });
    expect(parseWordLine('apple (苹果)')).toEqual({ headword: 'apple', meaning: '(苹果)' });
    expect(parseWordLine('apple')).toEqual({ headword: 'apple', meaning: '' });
    expect(parseWordLine('apple n.')).toEqual({ headword: 'apple', meaning: 'n.' });
  });

  it.each([
    ['apple - 苹果'],
    ['apple: 苹果'],
    ['apple = 苹果'],
    ['apple | 苹果'],
    ['apple\t: 苹果'],
    ['apple —— 苹果'],
  ])('drops the separator of %j', (line) => {
    expect(parseWordLine(line)).toEqual({ headword: 'apple', meaning: '苹果' });
  });

  it.each([
    ['放弃'],
    ['放弃 abandon'],
    ['123'],
    ['3D 立体'],
    ['apple, banana 水果'],
    ['he/she 他/她'],
    ['n. 名词'],
    [`${'a'.repeat(65)} 太长`],
  ])('rejects %j', (line) => {
    expect(parseWordLine(line)).toBe('invalid');
  });

  it('accepts a word of exactly 64 characters', () => {
    const word = `a${'b'.repeat(63)}`;
    expect(parseWordLine(`${word} 长`)).toEqual({ headword: word, meaning: '长' });
  });

  it.each([[''], ['   '], ['\t']])('treats %j as blank', (line) => {
    expect(parseWordLine(line)).toBe('blank');
  });
});

describe('parseWordList', () => {
  it('keeps the first of duplicate words across blocks and counts the others', () => {
    const list = parseWordList([
      { title: 'Unit 1', text: 'apple 苹果\nApple 另一个\r\nbanana 香蕉' },
      { text: 'APPLE\nbanana\rcherry 樱桃' },
    ]);
    expect(list.entryCount).toBe(3);
    expect(list.duplicates).toBe(3);
    expect(list.blocks).toEqual([
      {
        title: 'Unit 1',
        entries: [
          { wordKey: 'apple', headword: 'apple', meaning: '苹果' },
          { wordKey: 'banana', headword: 'banana', meaning: '香蕉' },
        ],
      },
      { entries: [{ wordKey: 'cherry', headword: 'cherry', meaning: '樱桃' }] },
    ]);
  });

  it('keys words like the dictionary and omits empty meanings', () => {
    const list = parseWordList([{ text: 'Look  Forward To\nO’Clock 点钟' }]);
    expect(list.blocks[0]?.entries).toEqual([
      { wordKey: 'look forward to', headword: 'Look Forward To' },
      { wordKey: "o'clock", headword: "O'Clock", meaning: '点钟' },
    ]);
  });

  it('reports invalid lines, trimmed, at most 50, each cut to 200 characters', () => {
    const long = `放弃${'很'.repeat(300)}`;
    const text = [' 放弃 ', '', long, ...Array.from({ length: 60 }, (_, index) => `${index}`)].join(
      '\n',
    );
    const list = parseWordList([{ text }]);
    expect(list.entryCount).toBe(0);
    expect(list.invalidLines).toHaveLength(50);
    expect(list.invalidLines[0]).toBe('放弃');
    expect(list.invalidLines[1]).toHaveLength(200);
  });

  it('gives an empty result for no blocks', () => {
    expect(parseWordList([])).toEqual({
      blocks: [],
      entryCount: 0,
      duplicates: 0,
      invalidLines: [],
    });
  });
});

function block(title: string | undefined, words: string[]): ParsedBlock {
  return {
    ...(title ? { title } : {}),
    entries: words.map((word) => ({ wordKey: word, headword: word })),
  };
}

function words(chapter: { entries: Array<{ wordKey: string }> }): string[] {
  return chapter.entries.map((entry) => entry.wordKey);
}

describe('layoutBlocks (order original)', () => {
  it('turns each block into a chapter and splits a larger block into numbered parts', () => {
    const chapters = layoutBlocks(
      [
        block('Unit 1', ['a', 'b', 'c', 'd', 'e', 'f', 'g']),
        block('Unit 2', ['h']),
        block(undefined, []),
        block(undefined, ['i', 'j', 'k', 'l']),
      ],
      3,
    );
    expect(chapters.map(({ position, title }) => ({ position, title }))).toEqual([
      { position: 1, title: 'Unit 1 1' },
      { position: 2, title: 'Unit 1 2' },
      { position: 3, title: 'Unit 1 3' },
      { position: 4, title: 'Unit 2' },
      { position: 5, title: undefined },
      { position: 6, title: undefined },
    ]);
    expect(chapters.map(words)).toEqual([
      ['a', 'b', 'c'],
      ['d', 'e', 'f'],
      ['g'],
      ['h'],
      ['i', 'j', 'k'],
      ['l'],
    ]);
    expect('title' in (chapters[4] ?? {})).toBe(false);
  });

  it('keeps the title of a block that fits into one chapter', () => {
    expect(layoutBlocks([block('Unit 1', ['a', 'b'])], 2).map((chapter) => chapter.title)).toEqual([
      'Unit 1',
    ]);
  });
});

describe('layoutMerged (orders alphabet and shuffle)', () => {
  const blocks = [block('Unit 1', ['pear', 'apple']), block('Unit 2', ['fig', 'kiwi', 'date'])];

  it('sorts every word of the book by key into untitled chapters', () => {
    const chapters = layoutMerged(blocks, 2, 'alphabet', 'book:1');
    expect(chapters.map(words)).toEqual([['apple', 'date'], ['fig', 'kiwi'], ['pear']]);
    expect(chapters.map((chapter) => chapter.position)).toEqual([1, 2, 3]);
    expect(chapters.every((chapter) => !('title' in chapter))).toBe(true);
  });

  it('shuffles deterministically by seed', () => {
    const first = layoutMerged(blocks, 5, 'shuffle', 'book:7').flatMap(words);
    expect(layoutMerged(blocks, 5, 'shuffle', 'book:7').flatMap(words)).toEqual(first);
    expect([...first].sort()).toEqual(['apple', 'date', 'fig', 'kiwi', 'pear']);
  });
});

describe('seededShuffle', () => {
  const items = Array.from({ length: 20 }, (_, index) => index);

  it('returns a permutation and leaves the input untouched', () => {
    const shuffled = seededShuffle(items, 'seed');
    expect([...shuffled].sort((left, right) => left - right)).toEqual(items);
    expect(items).toEqual(Array.from({ length: 20 }, (_, index) => index));
  });

  it('is deterministic per seed and differs between seeds', () => {
    expect(seededShuffle(items, 'seed')).toEqual(seededShuffle(items, 'seed'));
    expect(seededShuffle(items, 'seed')).not.toEqual(seededShuffle(items, 'other seed'));
    expect(seededShuffle([], 'seed')).toEqual([]);
  });
});
