/**
 * Where the text of a typing run came from, as data without UI text: the session view names the
 * run with it, and it is stored in the activity session's `meta.source`, so history lists name a
 * run in the current UI language (rows stored before have only their title).
 */

export type TypingSourceMeta =
  | {
      type: 'chapter';
      bookId: number;
      /** Built-in books are named by this key in the UI language. */
      builtinKey?: string;
      /** Stored title of the book (the name of a custom book). */
      bookTitle: string;
      chapterId: number;
      chapterPosition: number;
      chapterTitle?: string;
    }
  | { type: 'material'; materialId: number; title: string }
  | { type: 'errors' }
  | { type: 'custom' };

type ChapterSource = Extract<TypingSourceMeta, { type: 'chapter' }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value);

const isText = (value: unknown): value is string => typeof value === 'string';

function readChapter(source: Record<string, unknown>): ChapterSource | undefined {
  const { bookId, bookTitle, chapterId, chapterPosition, builtinKey, chapterTitle } = source;
  if (!isId(bookId) || !isText(bookTitle) || !isId(chapterId) || !isId(chapterPosition)) {
    return undefined;
  }
  return {
    type: 'chapter',
    bookId,
    bookTitle,
    chapterId,
    chapterPosition,
    ...(isText(builtinKey) ? { builtinKey } : {}),
    ...(isText(chapterTitle) ? { chapterTitle } : {}),
  };
}

/** The source stored in a typing session's `meta`; `undefined` when it is missing or broken. */
export function readTypingSource(meta: Record<string, unknown>): TypingSourceMeta | undefined {
  const source = meta.source;
  if (!isRecord(source)) return undefined;
  switch (source.type) {
    case 'errors':
    case 'custom':
      return { type: source.type };
    case 'material':
      return isId(source.materialId) && isText(source.title)
        ? { type: 'material', materialId: source.materialId, title: source.title }
        : undefined;
    case 'chapter':
      return readChapter(source);
    default:
      return undefined;
  }
}
