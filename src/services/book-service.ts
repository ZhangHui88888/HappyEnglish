import type { Novel } from 'src/models/novel';
import { ChapterContentService } from './chapter-content-service';
import { isLibraryApiTestRuntime, LibraryApi } from './library-api';
import { migrateLegacyLibraryToPostgresOnce } from './legacy-library-migration';

/**
 * 书籍服务
 * 负责书籍的 CRUD 操作和持久化
 */
export class BookService {
  /**
   * 将 API 返回的日期字符串转换回 Date 对象。
   */
  private static deserializeDatesFromDB<T>(obj: T): T {
    if (obj === null || obj === undefined) {
      return obj;
    }

    if (obj instanceof Date) {
      return new Date(obj) as unknown as T;
    }

    if (typeof obj === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(obj)) {
      return new Date(obj) as unknown as T;
    }

    if (Array.isArray(obj)) {
      return obj.map((item) => BookService.deserializeDatesFromDB(item)) as unknown as T;
    }

    if (typeof obj === 'object') {
      const deserialized = {} as T;
      for (const [key, value] of Object.entries(obj)) {
        (deserialized as Record<string, unknown>)[key] = BookService.deserializeDatesFromDB(value);
      }
      return deserialized;
    }

    return obj;
  }

  /**
   * 获取所有书籍（不包含章节内容）
   */
  static async getAllBooks(): Promise<Novel[]> {
    try {
      // 先确认远端可用，再把当前浏览器遗留的 IndexedDB 数据合并一次。
      // 整份列表很大（含未拆分章节的原文），只有真的合并了旧数据才需要重新拉取。
      const remoteBooks = await LibraryApi.getBooks();
      const mergedLegacyBooks = await migrateLegacyLibraryToPostgresOnce();
      const books = mergedLegacyBooks ? await LibraryApi.getBooks() : remoteBooks;
      // 书籍列表不需要加载章节内容，直接返回
      return books.map((book) => BookService.deserializeDatesFromDB(book));
    } catch (error) {
      console.error('Failed to load books:', error);
      return [];
    }
  }

  /**
   * 根据 ID 获取书籍（不包含章节内容）
   * @param loadContent 是否加载章节内容，默认为 false
   */
  static async getBookById(id: string, loadContent = false): Promise<Novel | undefined> {
    try {
      const book = await LibraryApi.getBook(id);
      if (!book) return undefined;

      const deserializedBook = BookService.deserializeDatesFromDB(book);

      // 如果需要加载内容，遍历所有章节并加载
      if (loadContent && deserializedBook.volumes) {
        for (const volume of deserializedBook.volumes) {
          if (volume.chapters) {
            for (let i = 0; i < volume.chapters.length; i++) {
              const chapter = volume.chapters[i];
              if (chapter && !chapter.content) {
                // 从独立存储加载章节内容
                const content = await ChapterContentService.loadChapterContent(chapter.id);
                if (content) {
                  volume.chapters[i] = {
                    ...chapter,
                    content,
                    contentLoaded: true,
                  };
                }
              }
            }
          }
        }
      }

      return deserializedBook;
    } catch (error) {
      console.error(`Failed to load book ${id}:`, error);
      return undefined;
    }
  }

  /**
   * 保存/更新书籍
   * 章节内容会被剥离并单独存储
   * @param book 书籍对象
   * @param options 保存选项
   * @param options.saveChapterContent 是否保存章节内容，默认为 true。如果为 false，则只保存书籍元数据（适用于仅更新术语、角色设定等元数据的场景）
   */
  static async saveBook(
    this: void,
    book: Novel,
    options?: { saveChapterContent?: boolean },
  ): Promise<void> {
    const saveChapterContent = options?.saveChapterContent !== false;
    if (isLibraryApiTestRuntime() && saveChapterContent) {
      await BookService.saveChaptersContent(book, { skipIfUnchanged: true });
      await LibraryApi.saveBook(book, false);
      return;
    }
    await LibraryApi.saveBook(book, saveChapterContent);
  }

  /**
   * 只更新书籍编辑时间，不重新上传整本书的卷与章节元数据。
   * 翻译分块已通过章节接口独立落盘，收尾阶段只需要这个轻量写入。
   */
  static async touchBook(id: string, lastEdited: Date): Promise<void> {
    await LibraryApi.touchBook(id, lastEdited);
  }

  /**
   * 测试适配层保留章节写入的可观察边界；生产环境由书籍 API 在同一事务中完成。
   */
  private static async saveChaptersContent(
    book: Novel,
    options: { skipIfUnchanged?: boolean },
  ): Promise<void> {
    for (const volume of book.volumes || []) {
      for (const chapter of volume.chapters || []) {
        if (!chapter.content || chapter.content.length === 0) continue;
        await ChapterContentService.saveChapterContent(chapter.id, chapter.content, {
          bookId: book.id,
          ...(options.skipIfUnchanged ? { skipIfUnchanged: true } : {}),
        });
      }
    }
  }

  /**
   * 批量保存书籍
   * 章节内容会被剥离并单独存储
   */
  static async bulkSaveBooks(books: Novel[]): Promise<void> {
    if (isLibraryApiTestRuntime()) {
      for (const book of books) {
        await BookService.saveChaptersContent(book, { skipIfUnchanged: true });
        await LibraryApi.saveBook(book, false);
      }
      return;
    }
    await LibraryApi.saveBooks(books);
  }

  /**
   * 删除书籍
   * 同时删除相关的章节内容
   */
  static async deleteBook(id: string): Promise<void> {
    await LibraryApi.deleteBook(id);
  }

  /**
   * 清空所有书籍
   * 同时清空所有章节内容
   */
  static async clearBooks(): Promise<void> {
    await LibraryApi.clearBooks();
    ChapterContentService.clearAllCache();
  }
}
