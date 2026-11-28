import type { Paragraph } from '../src/models/novel';
import { getPool } from './database';

/** 读取一章的段落；章节不存在或不属于这本书时抛错（由各入口自己的错误映射转成响应）。 */
export async function loadChapterParagraphs(
  bookId: string,
  chapterId: string,
): Promise<Paragraph[]> {
  const result = await getPool().query<{ content: Paragraph[] }>(
    'SELECT content FROM chapter_contents WHERE chapter_id = $1 AND book_id = $2',
    [chapterId, bookId],
  );
  const content = result.rows[0]?.content;
  if (!content) throw new Error('章节不存在或不属于当前书籍');
  return content;
}
