import {
  DEFAULT_TRANSLATION_SOURCE_LANGUAGE,
  DEFAULT_TRANSLATION_TARGET_LANGUAGE,
} from '../../../src/constants/languages';
import { getPool } from '../../database';
import type { EnglishSide } from './material-content';

/**
 * 小说章节的 SQL 片段（books 别名 b、jsonb_to_record 别名 r）。book_data 很大（含每章原文），
 * 每访问一次就要整体解压一次，所以书名和翻译方向用一次 jsonb_to_record 取出。
 * 判断规则与 chapterParagraphUnits 一致：段落的英文侧含英文字母或数字才算。
 */
export const BOOK_RECORD_SQL = `jsonb_to_record(b.book_data)
  AS r(title text, "translationSourceLanguage" text, "translationTargetLanguage" text)`;

/** 译文语言是英语 → 'target'（默认方向）；否则原文语言是英语 → 'source'；都不是 → NULL。 */
export const ENGLISH_SIDE_SQL = `CASE
  WHEN COALESCE(r."translationTargetLanguage", '${DEFAULT_TRANSLATION_TARGET_LANGUAGE}') ~* '^en(-|$)'
    THEN 'target'
  WHEN COALESCE(r."translationSourceLanguage", '${DEFAULT_TRANSLATION_SOURCE_LANGUAGE}') ~* '^en(-|$)'
    THEN 'source'
END`;

/** 便宜的预筛（不看是否选中）：章节里可能有英文段落。 */
export function chapterMayHaveEnglishSql(side: string, content: string): string {
  return `CASE ${side}
    WHEN 'target' THEN ${content} @? '$[*].translations[*].translation ? (@ like_regex "[A-Za-z0-9]")'
    WHEN 'source' THEN ${content} @? '$[*].text ? (@ like_regex "[A-Za-z0-9]")'
    ELSE FALSE
  END`;
}

/** 逐段展开章节内容；内容不是数组时当作没有段落。 */
export function paragraphsSql(content: string): string {
  return `jsonb_array_elements(CASE WHEN jsonb_typeof(${content}) = 'array' THEN ${content} ELSE '[]'::jsonb END)`;
}

/** 段落的英文侧（选中的译文或原文）含英文字母或数字。 */
export function paragraphHasEnglishSql(side: string, paragraph: string): string {
  return `CASE ${side}
    WHEN 'target' THEN jsonb_path_exists(${paragraph}->'translations',
      '$[*] ? (@.id == $selected && @.translation like_regex "[A-Za-z0-9]")',
      jsonb_build_object('selected', ${paragraph}->'selectedTranslationId'))
    WHEN 'source' THEN COALESCE(${paragraph}->>'text', '') ~ '[A-Za-z0-9]'
    ELSE FALSE
  END`;
}

/** 与 getChapterDisplayTitle 相同：有译名用译名，否则原名。 */
export function chapterTitleSql(chapter: string): string {
  return `CASE jsonb_typeof(${chapter}->'title')
    WHEN 'string' THEN btrim(${chapter}->>'title')
    WHEN 'object' THEN COALESCE(
      NULLIF(btrim(${chapter}->'title'->'translation'->>'translation'), ''),
      btrim(${chapter}->'title'->>'original'),
      '')
    ELSE ''
  END`;
}

const CHAPTER_META_SQL = `
SELECT COALESCE(r.title, '') AS book_title, ${ENGLISH_SIDE_SQL} AS side,
  (SELECT ${chapterTitleSql('c.chapter')}
     FROM jsonb_path_query(b.book_data, '$.volumes[*].chapters[*] ? (@.id == $id)',
       jsonb_build_object('id', $2::text)) AS c(chapter)
     LIMIT 1) AS chapter_title
FROM books b
CROSS JOIN LATERAL ${BOOK_RECORD_SQL}
WHERE b.id = $1`;

export interface ChapterMeta {
  bookTitle: string;
  side: EnglishSide | null;
  chapterTitle: string;
}

interface ChapterMetaRow {
  book_title: string;
  side: EnglishSide | null;
  chapter_title: string | null;
}

/** 书名、英文侧和章节标题；书不存在时返回 undefined。 */
export async function loadChapterMeta(
  bookId: string,
  chapterId: string,
): Promise<ChapterMeta | undefined> {
  const { rows } = await getPool().query<ChapterMetaRow>(CHAPTER_META_SQL, [bookId, chapterId]);
  const row = rows[0];
  if (!row) return undefined;
  return { bookTitle: row.book_title, side: row.side, chapterTitle: row.chapter_title ?? '' };
}
