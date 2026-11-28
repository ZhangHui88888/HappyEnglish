import { describe, expect, it } from 'vitest';
import { pickOptions, type OptionCandidate } from '../../server/practice/books/word-options';

function candidate(wordKey: string, text: string, pos = 'n.'): OptionCandidate {
  return { wordKey, sense: { pos, text } };
}

const target = candidate('apple', '苹果');
const session = [
  target,
  candidate('banana', '香蕉'),
  candidate('cherry', '樱桃'),
  candidate('grape', '葡萄'),
  candidate('lemon', '柠檬'),
];

describe('pickOptions', () => {
  it('returns the correct option and three distractors from the first pool', () => {
    const options = pickOptions(target, [session], 'chapter:1');
    expect(options).toHaveLength(4);
    expect(options).toContainEqual({ wordKey: 'apple', pos: 'n.', text: '苹果' });
    const keys = options?.map((option) => option.wordKey) ?? [];
    expect(new Set(keys).size).toBe(4);
    expect(keys.every((key) => session.some((word) => word.wordKey === key))).toBe(true);
  });

  it('is deterministic for a seed', () => {
    expect(pickOptions(target, [session], 'chapter:1')).toEqual(
      pickOptions(target, [session], 'chapter:1'),
    );
  });

  it('never uses the same word, an identical text or an empty text', () => {
    const pool = [
      candidate('apple', '别的'),
      candidate('pomme', ' 苹果 ', 'v.'),
      candidate('blank', '   '),
      candidate('banana', '香蕉'),
      candidate('plantain', '香蕉'),
      candidate('cherry', '樱桃'),
    ];
    expect(pickOptions(target, [pool], 'seed')).toBeUndefined();
    const options = pickOptions(target, [pool, [candidate('grape', '葡萄')]], 'seed');
    expect(options?.map((option) => option.text).sort()).toEqual(
      ['樱桃', '苹果', '葡萄', '香蕉'].sort(),
    );
  });

  it('takes the earlier pools first', () => {
    const later = [candidate('x1', '一'), candidate('x2', '二'), candidate('x3', '三')];
    const options = pickOptions(target, [session, later], 'seed');
    expect(options?.some((option) => option.wordKey.startsWith('x'))).toBe(false);
    const mixed = pickOptions(target, [[target, candidate('banana', '香蕉')], later], 'seed');
    const keys = mixed?.map((option) => option.wordKey) ?? [];
    expect(keys).toContain('banana');
    expect(keys.filter((key) => key.startsWith('x'))).toHaveLength(2);
  });

  it('gives up when fewer than three distractors fit', () => {
    expect(pickOptions(target, [[candidate('banana', '香蕉')]], 'seed')).toBeUndefined();
    expect(pickOptions(target, [], 'seed')).toBeUndefined();
  });
});
