import type { Novel, Paragraph } from 'src/models/novel';
import { splitBookPersistencePayload } from 'src/shared/book-persistence-payload';
import { getDB } from 'src/utils/indexed-db';

function serializeContent(content: Paragraph[]): string {
  return JSON.stringify(content);
}

export const LocalLibraryApi = {
  async getBooks(): Promise<Novel[]> {
    return await (await getDB()).getAll('books');
  },
  async getBook(id: string): Promise<Novel | undefined> {
    return await (await getDB()).get('books', id);
  },
  async saveBook(book: Novel, saveChapterContent: boolean): Promise<void> {
    const db = await getDB();
    const payload = splitBookPersistencePayload(book);
    if (saveChapterContent) {
      for (const item of payload.chapterContents) {
        await db.put('chapter-contents', {
          chapterId: item.chapterId,
          content: serializeContent(item.content),
          lastModified: new Date().toISOString(),
        });
      }
    }
    await db.put('books', payload.book);
  },
  async touchBook(id: string, lastEdited: Date): Promise<void> {
    const db = await getDB();
    const book = await db.get('books', id);
    if (!book) throw new Error(`书籍不存在: ${id}`);
    await db.put('books', { ...book, lastEdited });
  },
  async saveBooks(books: Novel[]): Promise<void> {
    for (const book of books) await LocalLibraryApi.saveBook(book, true);
  },
  async deleteBook(id: string): Promise<void> {
    const db = await getDB();
    const book = await db.get('books', id);
    for (const volume of book?.volumes || []) {
      for (const chapter of volume.chapters || []) {
        await db.delete('chapter-contents', chapter.id);
      }
    }
    await db.delete('books', id);
  },
  async clearBooks(): Promise<void> {
    const db = await getDB();
    await db.clear('books');
    await db.clear('chapter-contents');
  },
  async getChapterContent(id: string): Promise<Paragraph[] | undefined> {
    const value = await (await getDB()).get('chapter-contents', id);
    return value?.content ? (JSON.parse(value.content) as Paragraph[]) : undefined;
  },
  async getChapterContents(ids: string[]): Promise<Record<string, Paragraph[]>> {
    const values = await Promise.all(
      ids.map(async (id) => [id, await LocalLibraryApi.getChapterContent(id)] as const),
    );
    return Object.fromEntries(
      values.filter((entry): entry is readonly [string, Paragraph[]] => entry[1] !== undefined),
    );
  },
  async saveChapterContent(
    chapterId: string,
    _bookId: string,
    content: Paragraph[],
  ): Promise<void> {
    await (
      await getDB()
    ).put('chapter-contents', {
      chapterId,
      content: serializeContent(content),
      lastModified: new Date().toISOString(),
    });
  },
  async deleteChapterContent(id: string): Promise<void> {
    await (await getDB()).delete('chapter-contents', id);
  },
  async deleteChapterContents(ids: string[]): Promise<void> {
    const db = await getDB();
    for (const id of ids) await db.delete('chapter-contents', id);
  },
  async clearChapterContents(): Promise<void> {
    await (await getDB()).clear('chapter-contents');
  },
};
