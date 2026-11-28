import { describe, expect, it } from 'vitest';
import { resolveBulkTranslationChapterIds } from 'src/utils/bulk-translation';

const chapters = [
  { value: 'c1', volumeId: 'v1' },
  { value: 'c2', volumeId: 'v1' },
  { value: 'c3', volumeId: 'v1' },
  { value: 'c4', volumeId: 'v2' },
  { value: 'c5', volumeId: 'v2' },
];

describe('resolveBulkTranslationChapterIds', () => {
  it('从当前章开始按数量选择，且不会越过书籍末尾', () => {
    expect(
      resolveBulkTranslationChapterIds(chapters, {
        scope: 'next',
        selectedChapterId: 'c3',
        nextChapterCount: 10,
        selectedChapterIds: [],
      }),
    ).toEqual(['c3', 'c4', 'c5']);
  });

  it('选择当前章所在卷', () => {
    expect(
      resolveBulkTranslationChapterIds(chapters, {
        scope: 'volume',
        selectedChapterId: 'c4',
        nextChapterCount: 10,
        selectedChapterIds: [],
      }),
    ).toEqual(['c4', 'c5']);
  });

  it('自选章节仍按目录顺序执行并去除未知章节', () => {
    expect(
      resolveBulkTranslationChapterIds(chapters, {
        scope: 'selected',
        selectedChapterId: null,
        nextChapterCount: 10,
        selectedChapterIds: ['c5', 'missing', 'c2'],
      }),
    ).toEqual(['c2', 'c5']);
  });

  it('全本模式返回全部章节', () => {
    expect(
      resolveBulkTranslationChapterIds(chapters, {
        scope: 'all',
        selectedChapterId: null,
        nextChapterCount: 10,
        selectedChapterIds: [],
      }),
    ).toEqual(['c1', 'c2', 'c3', 'c4', 'c5']);
  });
});
