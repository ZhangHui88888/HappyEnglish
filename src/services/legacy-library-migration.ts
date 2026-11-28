import type { Novel } from 'src/models/novel';
import { getDB } from 'src/utils/indexed-db';
import { splitBookPersistencePayload } from 'src/shared/book-persistence-payload';
import type { ChapterContentSaveItem } from './library-api';
import { LibraryApi } from './library-api';

// v3 迁移把书籍元数据和正文拆开，避免大书首次打开时阻塞整个书库页面。
// 迁移为幂等 upsert，不会删除 PostgreSQL 中已有书籍。
const LEGACY_MIGRATION_KEY = 'happyenglish-postgres-library-migrated-v3';
const CHAPTER_BATCH_SIZE = 25;
let migrationPromise: Promise<boolean> | undefined;

/**
 * 从旧 IndexedDB 组装完整书籍。章节正文曾独立存储，上传 PostgreSQL 前必须补回。
 */
export async function readLegacyBooksForPostgresMigration(): Promise<Novel[]> {
  const db = await getDB();
  const books = await db.getAll('books');

  return Promise.all(
    books.map(async (book) => ({
      ...book,
      volumes: await Promise.all(
        (book.volumes || []).map(async (volume) => ({
          ...volume,
          chapters: await Promise.all(
            (volume.chapters || []).map(async (chapter) => {
              if (chapter.content !== undefined) return chapter;
              const stored = await db.get('chapter-contents', chapter.id);
              if (!stored?.content) return chapter;
              try {
                return { ...chapter, content: JSON.parse(stored.content) };
              } catch {
                console.warn(`跳过无法解析的旧章节内容：${chapter.id}`);
                return chapter;
              }
            }),
          ),
        })),
      ),
    })),
  );
}

async function migrateLegacyChapterContents(books: Novel[]): Promise<void> {
  const db = await getDB();
  let batch: ChapterContentSaveItem[] = [];

  const flush = async () => {
    if (batch.length === 0) return;
    const items = batch;
    batch = [];
    await LibraryApi.saveChapterContents(items);
  };

  for (const book of books) {
    for (const volume of book.volumes || []) {
      for (const chapter of volume.chapters || []) {
        let content = chapter.content;
        if (content === undefined) {
          const stored = await db.get('chapter-contents', chapter.id);
          if (!stored?.content) continue;
          try {
            content = JSON.parse(stored.content);
          } catch {
            console.warn(`跳过无法解析的旧章节内容：${chapter.id}`);
            continue;
          }
        }
        if (content === undefined) continue;
        batch.push({ chapterId: chapter.id, bookId: book.id, content });
        if (batch.length >= CHAPTER_BATCH_SIZE) await flush();
      }
    }
  }
  await flush();
}

async function migrateLegacyLibraryToPostgres(): Promise<boolean> {
  if (localStorage.getItem(LEGACY_MIGRATION_KEY) === 'done') return false;

  const db = await getDB();
  const books = (await db.getAll('books')) as Novel[];
  if (books.length === 0) {
    localStorage.setItem(LEGACY_MIGRATION_KEY, 'done');
    return false;
  }

  // 先保存不含正文的元数据，使书库无需等待数百万字正文上传即可展示。
  await LibraryApi.saveBooks(books.map((book) => splitBookPersistencePayload(book).book));
  void migrateLegacyChapterContents(books)
    .then(() => localStorage.setItem(LEGACY_MIGRATION_KEY, 'done'))
    .catch((error: unknown) => console.error('旧书章节正文迁移失败，可在下次刷新后继续：', error));
  return true;
}

/**
 * 每个浏览器配置文件只执行一次本地 IndexedDB → PostgreSQL 合并迁移。
 * 标记只在服务端成功保存后写入，因此断网或 API 未启动时可以安全重试。
 */
export async function migrateLegacyLibraryToPostgresOnce(): Promise<boolean> {
  migrationPromise ??= migrateLegacyLibraryToPostgres();
  return migrationPromise;
}
