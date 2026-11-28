import type { CandidateBook, ChapterCandidate } from '../../../src/models/practice-listening';
import { getPool } from '../../database';
import {
  BOOK_RECORD_SQL,
  ENGLISH_SIDE_SQL,
  chapterMayHaveEnglishSql,
  chapterTitleSql,
  paragraphHasEnglishSql,
  paragraphsSql,
} from './chapter-sql';

/**
 * 可导入为精听材料的小说章节。代价主要在逐章解压 chapter_contents.content：先用 jsonpath 预筛，
 * 只对命中的章节逐段精确计数；章节顺序和标题只对命中的章节从 book_data 里取。
 */

const CANDIDATE_BOOKS_SQL = `
WITH book_side AS (
  SELECT b.id, b.last_edited_at, COALESCE(r.title, '') AS title, ${ENGLISH_SIDE_SQL} AS side
  FROM books b
  CROSS JOIN LATERAL ${BOOK_RECORD_SQL}
)
SELECT bs.id AS book_id, bs.title AS book_title, count(*)::int AS translated_chapters
FROM book_side bs
JOIN chapter_contents cc ON cc.book_id = bs.id
WHERE CASE WHEN ${chapterMayHaveEnglishSql('bs.side', 'cc.content')}
  THEN EXISTS (
    SELECT 1 FROM ${paragraphsSql('cc.content')} AS p(item)
    WHERE ${paragraphHasEnglishSql('bs.side', 'p.item')})
  ELSE FALSE
END
GROUP BY bs.id, bs.title, bs.last_edited_at
ORDER BY bs.last_edited_at DESC, bs.id`;

const CHAPTER_CANDIDATES_SQL = `
WITH book AS (
  SELECT b.id, COALESCE(r.title, '') AS title, ${ENGLISH_SIDE_SQL} AS side
  FROM books b
  CROSS JOIN LATERAL ${BOOK_RECORD_SQL}
  WHERE b.id = $1
), hits AS (
  SELECT cc.chapter_id, counted.translated
  FROM book
  JOIN chapter_contents cc ON cc.book_id = book.id
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS translated
    FROM ${paragraphsSql('cc.content')} AS p(item)
    WHERE ${paragraphHasEnglishSql('book.side', 'p.item')}
  ) counted
  WHERE ${chapterMayHaveEnglishSql('book.side', 'cc.content')} AND counted.translated > 0
)
SELECT book.id AS book_id, book.title AS book_title, hits.chapter_id,
  ${chapterTitleSql('x.chapter')} AS chapter_title,
  hits.translated AS translated_paragraphs, m.id::int AS material_id
FROM book
JOIN books b ON b.id = book.id
CROSS JOIN LATERAL jsonb_path_query(b.book_data, '$.volumes[*].chapters[*] ? (@.id == $ids[*])',
  jsonb_build_object('ids', (SELECT COALESCE(jsonb_agg(hits.chapter_id), '[]'::jsonb) FROM hits)))
  WITH ORDINALITY AS x(chapter, position)
JOIN hits ON hits.chapter_id = x.chapter->>'id'
LEFT JOIN listening_materials m ON m.source_type = 'chapter' AND m.chapter_id = hits.chapter_id
ORDER BY x.position`;

interface CandidateBookRow {
  book_id: string;
  book_title: string;
  translated_chapters: number;
}

interface ChapterCandidateRow {
  book_id: string;
  book_title: string;
  chapter_id: string;
  chapter_title: string;
  translated_paragraphs: number;
  material_id: number | null;
}

/** 至少有一章带英文的书，最近编辑的在前。 */
export async function listCandidateBooks(): Promise<CandidateBook[]> {
  const { rows } = await getPool().query<CandidateBookRow>(CANDIDATE_BOOKS_SQL);
  return rows.map((row) => ({
    bookId: row.book_id,
    bookTitle: row.book_title,
    translatedChapters: row.translated_chapters,
  }));
}

/** 一本书里带英文的章节，按阅读顺序；已导入的带上材料 id。书不存在时为空列表。 */
export async function listChapterCandidates(bookId: string): Promise<ChapterCandidate[]> {
  const { rows } = await getPool().query<ChapterCandidateRow>(CHAPTER_CANDIDATES_SQL, [bookId]);
  return rows.map((row) => ({
    bookId: row.book_id,
    bookTitle: row.book_title,
    chapterId: row.chapter_id,
    chapterTitle: row.chapter_title,
    translatedParagraphs: row.translated_paragraphs,
    ...(row.material_id === null ? {} : { materialId: row.material_id }),
  }));
}
