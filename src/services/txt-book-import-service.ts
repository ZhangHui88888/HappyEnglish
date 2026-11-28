import type { Chapter, Paragraph, Volume } from 'src/models/novel';
import { generateShortId } from 'src/utils/id-generator';

export interface ParsedTxtBook {
  title: string;
  volumes: Volume[];
  chapterCount: number;
  paragraphCount: number;
  characterCount: number;
}

const CHAPTER_HEADING_PATTERN = /^(?:第[\d零〇一二三四五六七八九十百千万两]+[章节回卷部篇集]\s*.*|(?:序章|楔子|前言|后记|尾声|终章|番外(?:篇)?)(?:\s+.*)?|(?:chapter|part)\s+[\divxlcdm]+(?:\s+.*)?)$/i;

export function deriveBookTitleFromFileName(fileName: string): string {
  const title = fileName.trim().replace(/\.txt\s*$/i, '').trim();
  return title || '未命名书籍';
}

function isChapterHeading(line: string): boolean {
  return CHAPTER_HEADING_PATTERN.test(line.trim());
}

function createParagraph(text: string): Paragraph {
  return {
    id: generateShortId(),
    text,
    selectedTranslationId: '',
    translations: [],
  };
}

function createChapter(title: string, lines: string[]): Chapter {
  const now = new Date();
  const paragraphTexts = lines.map((line) => line.trim()).filter(Boolean);
  return {
    id: generateShortId(),
    title,
    content: paragraphTexts.map(createParagraph),
    contentLoaded: true,
    originalContent: paragraphTexts.join('\n'),
    createdAt: now,
    lastEdited: now,
  };
}

function splitIntoChapters(lines: string[]): Chapter[] {
  const chapters: Chapter[] = [];
  let currentTitle: string | null = null;
  let currentLines: string[] = [];

  const flushCurrent = () => {
    if (currentTitle !== null || currentLines.some((line) => line.trim())) {
      chapters.push(createChapter(currentTitle || '前言', currentLines));
    }
    currentLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line && isChapterHeading(line)) {
      flushCurrent();
      currentTitle = line;
      continue;
    }
    currentLines.push(rawLine);
  }

  flushCurrent();
  if (chapters.length === 0) {
    chapters.push(createChapter('正文', lines));
  } else if (chapters.length === 1 && currentTitle === null) {
    chapters[0] = createChapter('正文', lines);
  }
  return chapters;
}

export function parseTxtBookContent(fileName: string, rawContent: string): ParsedTxtBook {
  const normalizedContent = rawContent
    .replace(/^\ufeff/, '')
    .split(String.fromCharCode(0))
    .join('')
    .replace(/\r\n?/g, '\n');

  if (!normalizedContent.trim()) {
    throw new Error('TXT 文件没有可导入的正文');
  }

  const chapters = splitIntoChapters(normalizedContent.split('\n'));
  const paragraphCount = chapters.reduce((sum, chapter) => sum + (chapter.content?.length || 0), 0);
  if (paragraphCount === 0) {
    throw new Error('TXT 文件没有可导入的正文');
  }

  const volume: Volume = {
    id: generateShortId(),
    title: '全书',
    chapters,
  };

  return {
    title: deriveBookTitleFromFileName(fileName),
    volumes: [volume],
    chapterCount: chapters.length,
    paragraphCount,
    characterCount: chapters.reduce(
      (sum, chapter) =>
        sum + (chapter.content || []).reduce((chapterSum, paragraph) => chapterSum + paragraph.text.length, 0),
      0,
    ),
  };
}

function decodeTxtBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(buffer);
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(buffer);
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    try {
      return new TextDecoder('gb18030', { fatal: true }).decode(buffer);
    } catch {
      return new TextDecoder('utf-8').decode(buffer);
    }
  }
}

export async function parseTxtBookFile(file: File): Promise<ParsedTxtBook> {
  if (!/\.txt$/i.test(file.name)) {
    throw new Error('请选择 TXT 格式的小说文件');
  }
  return parseTxtBookContent(file.name, decodeTxtBuffer(await file.arrayBuffer()));
}
