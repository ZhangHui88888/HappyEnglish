import { describe, expect, it } from 'bun:test';
import './setup';
import { splitBookPersistencePayload } from '../shared/book-persistence-payload';
import type { Novel } from '../models/novel';

describe('splitBookPersistencePayload', () => {
  it('separates loaded chapter contents while preserving lightweight metadata', () => {
    const book: Novel = {
      id: 'book-1',
      title: '测试书籍',
      createdAt: new Date('2026-09-16T00:00:00.000Z'),
      lastEdited: new Date('2026-09-16T01:00:00.000Z'),
      volumes: [
        {
          id: 'volume-1',
          title: '正文',
          chapters: [
            {
              id: 'chapter-1',
              title: '第一章',
              createdAt: new Date('2026-09-16T00:00:00.000Z'),
              lastEdited: new Date('2026-09-16T01:00:00.000Z'),
              content: [
                { id: 'paragraph-1', text: '原文', selectedTranslationId: '', translations: [] },
              ],
            },
          ],
        },
      ],
    };

    const payload = splitBookPersistencePayload(book);

    expect(payload.book.volumes?.[0]?.chapters?.[0]?.content).toBeUndefined();
    expect(payload.book.volumes?.[0]?.chapters?.[0]?.contentLoaded).toBe(true);
    expect(payload.chapterContents).toEqual([
      {
        chapterId: 'chapter-1',
        content: [{ id: 'paragraph-1', text: '原文', selectedTranslationId: '', translations: [] }],
      },
    ]);
  });

  it('does not create a content write for an unloaded chapter', () => {
    const book: Novel = {
      id: 'book-1',
      title: '测试书籍',
      createdAt: new Date('2026-09-16T00:00:00.000Z'),
      lastEdited: new Date('2026-09-16T01:00:00.000Z'),
      volumes: [
        {
          id: 'volume-1',
          title: '正文',
          chapters: [
            {
              id: 'chapter-1',
              title: '第一章',
              createdAt: new Date('2026-09-16T00:00:00.000Z'),
              lastEdited: new Date('2026-09-16T01:00:00.000Z'),
              contentLoaded: false,
            },
          ],
        },
      ],
    };

    expect(splitBookPersistencePayload(book).chapterContents).toEqual([]);
  });
});
