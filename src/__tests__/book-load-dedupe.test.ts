import './setup';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { Novel } from 'src/models/novel';

const migrateLegacyLibrary = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock('src/services/legacy-library-migration', () => ({
  migrateLegacyLibraryToPostgresOnce: migrateLegacyLibrary,
}));

import { BookService } from 'src/services/book-service';
import { LibraryApi } from 'src/services/library-api';
import { useBooksStore } from 'src/stores/books';

function remoteBook(id: string): Novel {
  return {
    id,
    title: id,
    createdAt: '2026-09-16T00:00:00.000Z',
    lastEdited: '2026-09-16T00:00:00.000Z',
    volumes: [],
  } as unknown as Novel;
}

describe('书库加载只拉取一次整份书籍列表', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    migrateLegacyLibrary.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('没有旧数据需要合并时，getAllBooks 复用第一次响应', async () => {
    migrateLegacyLibrary.mockResolvedValue(false);
    const getBooks = vi.spyOn(LibraryApi, 'getBooks').mockResolvedValue([remoteBook('remote')]);

    const books = await BookService.getAllBooks();

    expect(getBooks).toHaveBeenCalledTimes(1);
    expect(books.map((book) => book.id)).toEqual(['remote']);
    expect(books[0]?.createdAt).toEqual(new Date('2026-09-16T00:00:00.000Z'));
  });

  it('旧数据刚合并进服务端时，getAllBooks 重新拉取合并后的列表', async () => {
    migrateLegacyLibrary.mockResolvedValue(true);
    const getBooks = vi
      .spyOn(LibraryApi, 'getBooks')
      .mockResolvedValueOnce([remoteBook('remote')])
      .mockResolvedValueOnce([remoteBook('remote'), remoteBook('legacy')]);

    const books = await BookService.getAllBooks();

    expect(getBooks).toHaveBeenCalledTimes(2);
    expect(books.map((book) => book.id)).toEqual(['remote', 'legacy']);
  });

  it('并发的 loadBooks 共用同一次加载', async () => {
    const getAllBooks = vi.spyOn(BookService, 'getAllBooks').mockResolvedValue([remoteBook('one')]);
    const store = useBooksStore();

    await Promise.all([store.loadBooks(), store.loadBooks(), store.loadBooks()]);

    expect(getAllBooks).toHaveBeenCalledTimes(1);
    expect(store.isLoaded).toBe(true);
    expect(store.isLoading).toBe(false);
    expect(store.books.map((book) => book.id)).toEqual(['one']);
  });

  it('加载完成后再次调用 loadBooks 不再请求', async () => {
    const getAllBooks = vi.spyOn(BookService, 'getAllBooks').mockResolvedValue([remoteBook('one')]);
    const store = useBooksStore();

    await store.loadBooks();
    await store.loadBooks();

    expect(getAllBooks).toHaveBeenCalledTimes(1);
  });
});
