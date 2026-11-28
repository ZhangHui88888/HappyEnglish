import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { Novel, Paragraph } from '../src/models/novel';
import { splitBookPersistencePayload } from '../src/shared/book-persistence-payload';

function toDate(value: Date | string, field: string): Date {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error(`${field} 不是有效时间`);
  return parsed;
}

function contentHash(content: Paragraph[]): string {
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

export async function upsertBook(
  client: PoolClient,
  rawBook: Novel,
  saveChapterContent: boolean,
): Promise<void> {
  const { book, chapterContents } = splitBookPersistencePayload(rawBook);
  await client.query(
    `INSERT INTO books (id, book_data, created_at, last_edited_at)
     VALUES ($1, $2::jsonb, $3, $4)
     ON CONFLICT (id) DO UPDATE SET
       book_data = EXCLUDED.book_data,
       created_at = EXCLUDED.created_at,
       last_edited_at = EXCLUDED.last_edited_at,
       updated_at = NOW()`,
    [
      book.id,
      JSON.stringify(book),
      toDate(book.createdAt, 'book.createdAt'),
      toDate(book.lastEdited, 'book.lastEdited'),
    ],
  );

  if (!saveChapterContent) return;
  for (const item of chapterContents) {
    await upsertChapterContent(client, item.chapterId, book.id, item.content);
  }
}

export async function upsertChapterContent(
  client: Pick<PoolClient, 'query'>,
  chapterId: string,
  bookId: string,
  content: Paragraph[],
): Promise<boolean> {
  const result = await client.query(
    `INSERT INTO chapter_contents (chapter_id, book_id, content, content_hash)
     VALUES ($1, $2, $3::jsonb, $4)
     ON CONFLICT (chapter_id) DO UPDATE SET
       book_id = EXCLUDED.book_id,
       content = EXCLUDED.content,
       content_hash = EXCLUDED.content_hash,
       last_modified_at = NOW()
     WHERE chapter_contents.content_hash IS DISTINCT FROM EXCLUDED.content_hash
     RETURNING chapter_id`,
    [chapterId, bookId, JSON.stringify(content), contentHash(content)],
  );
  return (result.rowCount ?? 0) > 0;
}
