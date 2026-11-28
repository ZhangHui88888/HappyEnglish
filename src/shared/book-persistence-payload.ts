import type { Chapter, Novel, Paragraph } from 'src/models/novel';

export interface ChapterContentPayload {
  chapterId: string;
  content: Paragraph[];
}

export interface BookPersistencePayload {
  book: Novel;
  chapterContents: ChapterContentPayload[];
}

function stripChapterContent(chapter: Chapter): Chapter {
  const {
    content,
    summary: _droppedSummary,
    ...metadata
  } = chapter as Chapter & { summary?: unknown };
  return {
    ...metadata,
    contentLoaded: content !== undefined,
  };
}

/**
 * 将章节正文从书籍元数据中拆出，供 PostgreSQL 的 books / chapter_contents 双表事务保存。
 */
export function splitBookPersistencePayload(book: Novel): BookPersistencePayload {
  const chapterContents: ChapterContentPayload[] = [];
  const volumes = book.volumes?.map((volume) => ({
    ...volume,
    chapters: volume.chapters?.map((chapter) => {
      if (chapter.content !== undefined) {
        chapterContents.push({ chapterId: chapter.id, content: chapter.content });
      }
      return stripChapterContent(chapter);
    }),
  }));

  return {
    book: { ...book, ...(volumes ? { volumes } : {}) },
    chapterContents,
  };
}
