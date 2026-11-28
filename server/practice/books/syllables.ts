import { hyphenateSync } from 'hyphen/en';

/** 空格、连字符、撇号把词头分成若干段，分隔符原样保留。 */
const SEPARATORS = /([\s'’-]+)/;
/** 只有纯字母且不少于 4 个字母的段才交给断词算法。 */
const SPLITTABLE_SEGMENT = /^[A-Za-z]{4,}$/;
const HYPHENATION_OPTIONS = { hyphenChar: '·', minWordLength: 4 } as const;

/**
 * 给词头标出音节分隔点："committee" → "com·mit·tee"；拆不开时原样返回。
 * 用的是 TeX 断词模式（哪里可以换行），不是严格的音节划分，分段数不保证等于音节数。
 */
export function splitSyllables(headword: string): string {
  return headword
    .split(SEPARATORS)
    .map((segment) =>
      SPLITTABLE_SEGMENT.test(segment) ? hyphenateSync(segment, HYPHENATION_OPTIONS) : segment,
    )
    .join('');
}
