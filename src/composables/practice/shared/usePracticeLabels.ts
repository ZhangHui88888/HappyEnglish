import { useI18n } from 'vue-i18n';
import { BUILTIN_BOOK_TAGS, WORD_SESSION_MODES, type PracticeView } from 'src/constants/practice';
import type { PracticeSession, PracticeSessionKind, WordBookRef } from 'src/models/practice';
import { isDrillType } from 'src/services/practice/drills/drill-types';
import {
  readTypingSource,
  type TypingSourceMeta,
} from 'src/services/practice/typing/typing-source';

/** A section of the practice page; `vocabulary` is the reading vocabulary page it links to. */
export type PracticeSection = PracticeView | 'hub' | 'vocabulary';

/** What names a book: a stored record, or the title and key a typing run keeps. */
type NamedBook = WordBookRef | { title: string; builtinKey?: string | undefined };

export interface PracticeLabels {
  /** Translated name of a built-in book (by `builtinKey`), the stored title of any other book. */
  bookTitle: (book: NamedBook) => string;
  /** The chapter's own title, or "Chapter N" in the UI language when it has none. */
  chapterTitle: (chapter: { position: number; title?: string | undefined }) => string;
  /** Name of a word-session mode; `''` for any other mode (activity sessions name their own). */
  modeLabel: (mode: string) => string;
  kindLabel: (kind: PracticeSessionKind) => string;
  /** "Book · Chapter", the material's title or the source's name of a typing run. */
  typingSourceName: (source: TypingSourceMeta) => string;
  /**
   * "Book · Chapter", the material's title, the drill's or the typing source's name (in the UI
   * language, from the session's data), the stored title, or the kind's name.
   */
  sessionTitle: (session: PracticeSession) => string;
  sectionLabel: (section: PracticeSection) => string;
}

/** Contract values are snake_case or kebab-case, i18n keys are camelCase. */
const toKey = (value: string): string =>
  value.replace(/[_-]([a-z])/g, (_match, letter: string) => letter.toUpperCase());

const MODE_KEYS = new Map<string, string>(WORD_SESSION_MODES.map((mode) => [mode, toKey(mode)]));
const TITLE_SEPARATOR = ' · ';

/** Names of books, chapters, modes, session kinds and sections in the UI language. */
export function usePracticeLabels(): PracticeLabels {
  const { t } = useI18n();

  const bookTitle: PracticeLabels['bookTitle'] = (book) =>
    book.builtinKey !== undefined && BUILTIN_BOOK_TAGS.includes(book.builtinKey)
      ? t(`practice.common.builtinBooks.${book.builtinKey}`)
      : book.title;

  const chapterTitle: PracticeLabels['chapterTitle'] = (chapter) => {
    const title = chapter.title?.trim();
    return title ? title : t('practice.common.chapterNumber', { n: chapter.position });
  };

  const modeLabel = (mode: string): string => {
    const key = MODE_KEYS.get(mode);
    return key ? t(`practice.common.modes.${key}`) : '';
  };

  const kindLabel = (kind: PracticeSessionKind): string => t(`practice.common.kinds.${kind}`);

  const typingSourceName = (source: TypingSourceMeta): string => {
    if (source.type === 'chapter') {
      const book = bookTitle({ title: source.bookTitle, builtinKey: source.builtinKey });
      const chapter = chapterTitle({
        position: source.chapterPosition,
        title: source.chapterTitle,
      });
      return `${book}${TITLE_SEPARATOR}${chapter}`;
    }
    return source.type === 'material' ? source.title : t(`practice.typing.sources.${source.type}`);
  };

  /**
   * Activity sessions store a title in the language of the day they were made; the drill type
   * (`mode`) and a typing run's `meta.source` name them in today's language. `undefined` when the
   * session carries neither (older typing runs keep their stored title).
   */
  const activityTitle = (session: PracticeSession): string | undefined => {
    if (session.kind === 'drill') {
      return isDrillType(session.mode)
        ? t(`practice.drills.types.${session.mode}.name`)
        : undefined;
    }
    const source = session.kind === 'typing' ? readTypingSource(session.meta) : undefined;
    if (!source) return undefined;
    return source.type === 'material' && session.material
      ? session.material.title
      : typingSourceName(source);
  };

  const sessionChapter = (session: PracticeSession): string => {
    if (session.chapter) return chapterTitle(session.chapter);
    return session.chapterPosition === undefined
      ? ''
      : chapterTitle({ position: session.chapterPosition });
  };

  const sessionTitle = (session: PracticeSession): string => {
    const activity = activityTitle(session);
    if (activity !== undefined) return activity;
    const name = session.book
      ? bookTitle(session.book)
      : (session.material?.title ?? session.title);
    const parts = [name.trim(), sessionChapter(session)].filter((part) => part !== '');
    return parts.length > 0 ? parts.join(TITLE_SEPARATOR) : kindLabel(session.kind);
  };

  const sectionLabel = (section: PracticeSection): string =>
    t(`practice.common.sections.${toKey(section)}`);

  return {
    bookTitle,
    chapterTitle,
    modeLabel,
    kindLabel,
    typingSourceName,
    sessionTitle,
    sectionLabel,
  };
}
