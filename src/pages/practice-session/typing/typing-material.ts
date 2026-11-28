/**
 * Loads what a typing run types: the words of the mistake book, of a chapter or of the custom
 * box, or the sentences of a listening material, as a normal-mode text and a game word pool.
 */
import type { TypingTarget } from 'src/composables/practice/shared/usePracticeNavigation';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { PracticeApi } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import {
  customTypingEntries,
  readCustomTypingText,
} from 'src/services/practice/typing/custom-words';
import {
  gameWordsFromEntries,
  gameWordsFromSentences,
  typingTextOf,
  type TypingText,
} from 'src/services/practice/typing/typing-text';
import type { TypingSourceMeta } from 'src/services/practice/typing/typing-source';

export interface TypingMaterial {
  /** The normal mode's text. */
  text: TypingText;
  /** The game's words. */
  pool: string[];
  /** What the run is named by (in the UI language) and what its stored session keeps. */
  source: TypingSourceMeta;
}

function fromEntries(entries: readonly string[], source: TypingSourceMeta): TypingMaterial {
  return { text: typingTextOf(entries), pool: gameWordsFromEntries(entries), source };
}

async function loadErrorWords(): Promise<TypingMaterial> {
  const page = await PracticeApi.listErrorWords({ sample: PRACTICE_LIMITS.errorSample });
  return fromEntries(
    page.items.map((item) => item.headword),
    { type: 'errors' },
  );
}

async function loadChapter(target: TypingTarget): Promise<TypingMaterial> {
  const { book, chapter, words } = await PracticeApi.getChapterWords(
    target.bookId ?? 0,
    target.chapterId ?? 0,
  );
  return fromEntries(
    words.map((word) => word.headword),
    {
      type: 'chapter',
      bookId: book.id,
      bookTitle: book.title,
      chapterId: chapter.id,
      chapterPosition: chapter.position,
      ...(book.builtinKey === undefined ? {} : { builtinKey: book.builtinKey }),
      ...(chapter.title === undefined ? {} : { chapterTitle: chapter.title }),
    },
  );
}

async function loadListeningMaterial(target: TypingTarget): Promise<TypingMaterial> {
  const { material } = await PracticeListeningApi.getMaterial(target.materialId ?? 0);
  const sentences = material.sentences.map((sentence) => sentence.textEn);
  return {
    text: typingTextOf(sentences),
    pool: gameWordsFromSentences(sentences),
    source: { type: 'material', materialId: material.id, title: material.title },
  };
}

function loadCustomWords(): Promise<TypingMaterial> {
  return Promise.resolve(
    fromEntries(customTypingEntries(readCustomTypingText()), { type: 'custom' }),
  );
}

const LOADERS: Record<TypingTarget['source'], (target: TypingTarget) => Promise<TypingMaterial>> = {
  errors: loadErrorWords,
  chapter: loadChapter,
  material: loadListeningMaterial,
  custom: loadCustomWords,
};

export function loadTypingMaterial(target: TypingTarget): Promise<TypingMaterial> {
  return LOADERS[target.source](target);
}

/** Nothing to type in the run's mode: the view shows the source's empty state. */
export function isMaterialEmpty(material: TypingMaterial, mode: TypingTarget['mode']): boolean {
  return mode === 'game' ? material.pool.length === 0 : material.text.text === '';
}
