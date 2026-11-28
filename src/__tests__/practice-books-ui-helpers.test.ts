import { describe, expect, it } from 'vitest';
import type { WordBookChapter, WordBookSummary } from 'src/models/practice';
import { continueChapter, unfinishedProgress } from 'src/pages/practice-page/books/book-continue';
import {
  basicSkipTags,
  learnedPercent,
  orderChoices,
  splitShelves,
} from 'src/pages/practice-page/books/book-library';
import {
  countLines,
  draftFromInput,
  draftProblems,
  draftSnapshot,
  emptyDraft,
  hasSaveReport,
  moveBlock,
  newBlock,
  toBookInput,
} from 'src/pages/practice-page/books/custom-book-draft';
import { makeBookDetail } from './practice-fixtures';

const chapter = (id: number, extra: Partial<WordBookChapter> = {}): WordBookChapter => ({
  id,
  position: id - 100,
  wordCount: 50,
  learnedWords: 0,
  masteredWords: 0,
  ...extra,
});

const done = (id: number): WordBookChapter => chapter(id, { lastAccuracy: 0.9, completed: true });
/** Every word of the chapter is mastered (e.g. "mark all as known"); it has no session. */
const known = (id: number): WordBookChapter => chapter(id, { masteredWords: 50 });

describe('continueChapter', () => {
  it('stays on the last studied chapter while it is open', () => {
    const chapters = [done(101), chapter(102, { unfinishedSessionId: 7 }), chapter(103)];
    expect(continueChapter({ chapters, lastChapterId: 102 })?.id).toBe(102);
    expect(continueChapter({ chapters: [done(101), chapter(102)], lastChapterId: 102 })?.id).toBe(
      102,
    );
  });

  it('moves on to the next open chapter, wrapping around to earlier ones', () => {
    expect(
      continueChapter({ chapters: [chapter(101), done(102), chapter(103)], lastChapterId: 102 })
        ?.id,
    ).toBe(103);
    expect(
      continueChapter({ chapters: [chapter(101), done(102), done(103)], lastChapterId: 103 })?.id,
    ).toBe(101);
  });

  it('starts at the first open chapter of a book that was never studied', () => {
    expect(continueChapter({ chapters: [done(101), chapter(102)] })?.id).toBe(102);
  });

  it('goes to the chapter after the last one when every chapter is done', () => {
    const chapters = [done(101), done(102), done(103)];
    expect(continueChapter({ chapters, lastChapterId: 102 })?.id).toBe(103);
    expect(continueChapter({ chapters, lastChapterId: 103 })?.id).toBe(101);
    expect(continueChapter({ chapters })?.id).toBe(101);
    expect(continueChapter({ chapters: [] })).toBeUndefined();
  });

  it('counts a completed chapter as done even when no word was answered', () => {
    const skipped = chapter(101, { completed: true });
    expect(continueChapter({ chapters: [skipped, chapter(102)], lastChapterId: 101 })?.id).toBe(
      102,
    );
  });

  it('moves past chapters whose words are all mastered', () => {
    // Chapter 1 done, chapter 2 marked as known as a whole: continue goes on with chapter 3.
    const chapters = [done(101), known(102), chapter(103)];
    expect(continueChapter({ chapters, lastChapterId: 101 })?.id).toBe(103);
    expect(continueChapter({ chapters, lastChapterId: 102 })?.id).toBe(103);
    // An unfinished session is reopened as it is, whatever its words are now.
    const resumable = [done(101), chapter(102, { masteredWords: 50, unfinishedSessionId: 9 })];
    expect(continueChapter({ chapters: resumable, lastChapterId: 101 })?.id).toBe(102);
  });

  it('skips mastered chapters when every chapter is done, and gives up when all are mastered', () => {
    const chapters = [done(101), known(102), done(103)];
    expect(continueChapter({ chapters, lastChapterId: 101 })?.id).toBe(103);
    expect(continueChapter({ chapters: [known(101), known(102)], lastChapterId: 101 })).toBe(
      undefined,
    );
  });
});

describe('unfinishedProgress', () => {
  it('counts the words of the unfinished session, else of the chapter', () => {
    expect(unfinishedProgress(chapter(101))).toBeUndefined();
    const started = { unfinishedSessionId: 7, unfinishedCompleted: 12 };
    expect(unfinishedProgress(chapter(101, { ...started, unfinishedTotal: 40 }))).toEqual({
      done: 12,
      total: 40,
    });
    expect(unfinishedProgress(chapter(101, started))).toEqual({ done: 12, total: 50 });
  });
});

describe('book-library', () => {
  const summary = (overrides: Partial<WordBookSummary>): WordBookSummary => {
    const { chapters: _chapters, ...book } = makeBookDetail(1, overrides);
    return book;
  };

  it('puts custom and added books in the library, the newest studied first', () => {
    const books = [
      summary({ id: 1, inLibrary: true }),
      summary({ id: 2, inLibrary: false }),
      summary({ id: 3, inLibrary: true, lastStudiedAt: '2026-11-27T08:00:00.000Z' }),
      summary({ id: 4, kind: 'custom', inLibrary: false }),
    ];
    const { library, catalog } = splitShelves(books);
    expect(library.map((book) => book.id)).toEqual([3, 1, 4]);
    expect(catalog.map((book) => book.id)).toEqual([1, 2, 3]);
  });

  it('computes percentages, orders and the basic lists a book may skip', () => {
    expect(learnedPercent(30, 150)).toBe(20);
    expect(learnedPercent(5, 0)).toBe(0);
    expect(learnedPercent(200, 150)).toBe(100);
    expect(orderChoices('builtin')).toEqual(['frequency', 'alphabet', 'shuffle']);
    expect(orderChoices('custom')).toEqual(['original', 'alphabet', 'shuffle']);
    expect(basicSkipTags('ielts')).toEqual(['zk', 'gk']);
    expect(basicSkipTags('gk')).toEqual(['zk']);
    expect(basicSkipTags('zk')).toEqual([]);
  });
});

describe('custom-book-draft', () => {
  it('turns a draft into the request body without empty blocks or blank titles', () => {
    const draft = {
      title: '  Unit words ',
      description: ' ',
      wordsPerChapter: 30,
      blocks: [newBlock('  ', 'apple\n\n  river  '), newBlock('Empty', ' \n '), newBlock('B', 'c')],
    };
    expect(countLines('apple\n\n  river  ')).toBe(2);
    expect(toBookInput(draft)).toEqual({
      title: 'Unit words',
      wordsPerChapter: 30,
      chapters: [{ text: 'apple\n\n  river  ' }, { title: 'B', text: 'c' }],
    });
    expect(draftSnapshot({ ...draft, blocks: [...draft.blocks, newBlock()] })).toBe(
      draftSnapshot(draft),
    );
  });

  it('reports what keeps a draft from being saved', () => {
    expect(draftProblems(emptyDraft())).toEqual(['title', 'words']);
    expect(
      draftProblems({
        ...emptyDraft(),
        title: 'x',
        wordsPerChapter: 4,
        blocks: [newBlock('', 'a')],
      }),
    ).toEqual(['wordsPerChapter']);
  });

  it('restores a stored submission and moves blocks within bounds', () => {
    const draft = draftFromInput({
      title: 'T',
      wordsPerChapter: 15,
      chapters: [{ title: 'One', text: 'a' }, { text: 'b' }],
    });
    expect(draft.blocks.map((block) => block.title)).toEqual(['One', '']);
    expect(draftFromInput({ title: 'T', wordsPerChapter: 15, chapters: [] }).blocks).toHaveLength(
      1,
    );
    const moved = moveBlock(draft.blocks, 1, -1);
    expect(moved.map((block) => block.text)).toEqual(['b', 'a']);
    expect(moveBlock(draft.blocks, 0, -1).map((block) => block.text)).toEqual(['a', 'b']);
  });

  it('knows when a save result is worth showing', () => {
    const book = makeBookDetail(1);
    expect(hasSaveReport({ book, duplicates: 0, invalidLines: [], unmatched: [] })).toBe(false);
    expect(hasSaveReport({ book, duplicates: 0, invalidLines: [], unmatched: ['zzqx'] })).toBe(
      true,
    );
  });
});
