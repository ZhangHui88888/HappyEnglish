import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { WordBookChapterInput, WordBookInput, WordBookSaveResult } from 'src/models/practice';

/** One chapter block of the custom word book editor. `key` only identifies it in lists. */
export interface ChapterBlockDraft {
  key: number;
  title: string;
  text: string;
}

export interface CustomBookDraft {
  title: string;
  description: string;
  wordsPerChapter: number;
  blocks: ChapterBlockDraft[];
}

export type DraftProblem = 'title' | 'wordsPerChapter' | 'words';

/** Chapter size a new custom book starts with. */
const DEFAULT_WORDS_PER_CHAPTER = 50;

let lastBlockKey = 0;

export function newBlock(title = '', text = ''): ChapterBlockDraft {
  lastBlockKey += 1;
  return { key: lastBlockKey, title, text };
}

export function emptyDraft(): CustomBookDraft {
  return {
    title: '',
    description: '',
    wordsPerChapter: DEFAULT_WORDS_PER_CHAPTER,
    blocks: [newBlock()],
  };
}

/** The editor state for a stored submission (`GET /books/:id/source`). */
export function draftFromInput(input: WordBookInput): CustomBookDraft {
  const blocks = input.chapters.map((chapter) => newBlock(chapter.title ?? '', chapter.text));
  return {
    title: input.title,
    description: input.description ?? '',
    wordsPerChapter: input.wordsPerChapter,
    blocks: blocks.length > 0 ? blocks : [newBlock()],
  };
}

/** Lines that hold anything but whitespace: what the server will try to read as words. */
export function countLines(text: string): number {
  return text.split('\n').filter((line) => line.trim() !== '').length;
}

export function draftLineCount(draft: CustomBookDraft): number {
  return draft.blocks.reduce((sum, block) => sum + countLines(block.text), 0);
}

export function isValidWordsPerChapter(value: number): boolean {
  const { min, max } = PRACTICE_LIMITS.wordsPerChapter;
  return Number.isInteger(value) && value >= min && value <= max;
}

/** What keeps the draft from being saved, in the order of the form. */
export function draftProblems(draft: CustomBookDraft): DraftProblem[] {
  const problems: DraftProblem[] = [];
  if (draft.title.trim() === '') problems.push('title');
  if (!isValidWordsPerChapter(draft.wordsPerChapter)) problems.push('wordsPerChapter');
  if (draftLineCount(draft) === 0) problems.push('words');
  return problems;
}

function toChapterInput(block: ChapterBlockDraft): WordBookChapterInput {
  const title = block.title.trim();
  return { ...(title ? { title } : {}), text: block.text };
}

/** The request body of `POST /books` / `PUT /books/:id`; blocks without any line are left out. */
export function toBookInput(draft: CustomBookDraft): WordBookInput {
  const description = draft.description.trim();
  return {
    title: draft.title.trim(),
    ...(description ? { description } : {}),
    wordsPerChapter: draft.wordsPerChapter,
    chapters: draft.blocks.filter((block) => countLines(block.text) > 0).map(toChapterInput),
  };
}

/** Comparable form of a draft: two drafts that would save the same book have the same snapshot. */
export function draftSnapshot(draft: CustomBookDraft): string {
  return JSON.stringify(toBookInput(draft));
}

/** Moves the block at `index` one place up (`-1`) or down (`1`); out-of-range moves change nothing. */
export function moveBlock(
  blocks: readonly ChapterBlockDraft[],
  index: number,
  offset: -1 | 1,
): ChapterBlockDraft[] {
  const target = index + offset;
  const moved = blocks[index];
  if (!moved || target < 0 || target >= blocks.length) return [...blocks];
  const rest = blocks.filter((_block, position) => position !== index);
  return [...rest.slice(0, target), moved, ...rest.slice(target)];
}

/** Whether the save result has anything the learner should read before going on. */
export function hasSaveReport(result: WordBookSaveResult): boolean {
  return result.duplicates > 0 || result.invalidLines.length > 0 || result.unmatched.length > 0;
}
