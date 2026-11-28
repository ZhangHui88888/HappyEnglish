import type { Novel, Paragraph } from 'src/models/novel';
import { serializeDates } from 'src/utils/serialize-dates';

const API_BASE_URL = import.meta.env.VITE_LIBRARY_API_BASE_URL || '/api';

export function isLibraryApiTestRuntime(): boolean {
  return import.meta.env.MODE === 'test';
}

async function testAdapter() {
  return (await import('./library-api-indexeddb-adapter')).LocalLibraryApi;
}

interface ApiErrorBody {
  error?: string;
}

export interface ChapterContentSaveItem {
  chapterId: string;
  bookId: string;
  content: Paragraph[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
    throw new Error(body.error || `书库服务请求失败（${response.status}）`);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const LibraryApi = {
  getBooks: async (): Promise<Novel[]> =>
    isLibraryApiTestRuntime() ? (await testAdapter()).getBooks() : request<Novel[]>('/books'),
  getBook: async (id: string): Promise<Novel | undefined> =>
    isLibraryApiTestRuntime()
      ? (await testAdapter()).getBook(id)
      : request<Novel | undefined>(`/books/${id}`),
  saveBook: (book: Novel, saveChapterContent: boolean): Promise<void> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.saveBook(book, saveChapterContent))
      : request<void>(`/books/${book.id}`, {
          method: 'PUT',
          body: JSON.stringify({ book: serializeDates(book), saveChapterContent }),
        }),
  touchBook: (id: string, lastEdited: Date): Promise<void> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.touchBook(id, lastEdited))
      : request<void>(`/books/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ lastEdited: lastEdited.toISOString() }),
        }),
  saveBooks: (books: Novel[]): Promise<void> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.saveBooks(books))
      : request<void>('/books/bulk', {
          method: 'PUT',
          body: JSON.stringify({ books: books.map((book) => serializeDates(book)) }),
        }),
  deleteBook: (id: string): Promise<void> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.deleteBook(id))
      : request<void>(`/books/${id}`, { method: 'DELETE' }),
  clearBooks: (): Promise<void> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.clearBooks())
      : request<void>('/books', { method: 'DELETE' }),
  getChapterContent: (id: string): Promise<Paragraph[] | undefined> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.getChapterContent(id))
      : request<Paragraph[] | undefined>(`/chapter-contents/${id}`),
  getChapterContents: (ids: string[]): Promise<Record<string, Paragraph[]>> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.getChapterContents(ids))
      : request<Record<string, Paragraph[]>>('/chapter-contents/batch', {
          method: 'POST',
          body: JSON.stringify({ ids }),
        }),
  saveChapterContent: (chapterId: string, bookId: string, content: Paragraph[]): Promise<void> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.saveChapterContent(chapterId, bookId, content))
      : request<void>(`/chapter-contents/${chapterId}`, {
          method: 'PUT',
          body: JSON.stringify({ bookId, content }),
        }),
  saveChapterContents: (items: ChapterContentSaveItem[]): Promise<void> =>
    isLibraryApiTestRuntime()
      ? Promise.all(
          items.map((item) =>
            testAdapter().then((adapter) =>
              adapter.saveChapterContent(item.chapterId, item.bookId, item.content),
            ),
          ),
        ).then(() => undefined)
      : request<void>('/chapter-contents/bulk', {
          method: 'PUT',
          body: JSON.stringify({ items }),
        }),
  deleteChapterContent: (id: string): Promise<void> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.deleteChapterContent(id))
      : request<void>(`/chapter-contents/${id}`, { method: 'DELETE' }),
  deleteChapterContents: (ids: string[]): Promise<void> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.deleteChapterContents(ids))
      : request<void>('/chapter-contents/batch', {
          method: 'DELETE',
          body: JSON.stringify({ ids }),
        }),
  clearChapterContents: (): Promise<void> =>
    isLibraryApiTestRuntime()
      ? testAdapter().then((adapter) => adapter.clearChapterContents())
      : request<void>('/chapter-contents', { method: 'DELETE' }),
};
