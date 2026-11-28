import { beforeEach, describe, expect, it } from 'bun:test';
import './setup';
import { getDB } from '../utils/indexed-db';
import {
  migrateLegacyLibraryToPostgresOnce,
  readLegacyBooksForPostgresMigration,
} from '../services/legacy-library-migration';
import { LibraryApi } from '../services/library-api';

describe('readLegacyBooksForPostgresMigration', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('books');
    await db.clear('chapter-contents');
  });

  it('reassembles separate IndexedDB chapter content before uploading it to PostgreSQL', async () => {
    const db = await getDB();
    await db.put('books', {
      id: 'legacy-book',
      title: '旧书库',
      createdAt: new Date('2026-09-16T00:00:00.000Z'),
      lastEdited: new Date('2026-09-16T00:00:00.000Z'),
      volumes: [
        {
          id: 'volume-1',
          title: '正文',
          chapters: [
            {
              id: 'legacy-chapter',
              title: '第一章',
              createdAt: new Date('2026-09-16T00:00:00.000Z'),
              lastEdited: new Date('2026-09-16T00:00:00.000Z'),
              contentLoaded: true,
            },
          ],
        },
      ],
    });
    await db.put('chapter-contents', {
      chapterId: 'legacy-chapter',
      content: JSON.stringify([
        { id: 'paragraph-1', text: '旧正文', selectedTranslationId: '', translations: [] },
      ]),
      lastModified: '2026-09-16T00:00:00.000Z',
    });

    const books = await readLegacyBooksForPostgresMigration();

    expect(books[0]?.volumes?.[0]?.chapters?.[0]?.content?.[0]?.text).toBe('旧正文');
  });

  it('retries the one-time import for profiles that were marked by the first migration release', async () => {
    localStorage.setItem('happyenglish-postgres-library-migrated-v1', 'done');
    const db = await getDB();
    await db.put('books', {
      id: 'recoverable-legacy-book',
      title: '待恢复旧书',
      createdAt: new Date('2026-09-16T00:00:00.000Z'),
      lastEdited: new Date('2026-09-16T00:00:00.000Z'),
      volumes: [],
    });

    const migrated = await migrateLegacyLibraryToPostgresOnce();
    const recovered = await LibraryApi.getBook('recoverable-legacy-book');

    expect(migrated).toBe(true);
    expect(recovered).toMatchObject({
      title: '待恢复旧书',
    });
  });
});
