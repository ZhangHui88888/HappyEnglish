import { seededShuffle } from './seeded-random';
import type { ParsedBlock, ParsedEntry } from './word-list-parser';

/** One chapter of a custom book before it is stored; `position` counts from 1. */
export interface ChapterLayout {
  position: number;
  title?: string;
  entries: ParsedEntry[];
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const parts: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    parts.push(items.slice(start, start + size));
  }
  return parts;
}

function partTitle(title: string | undefined, index: number, parts: number): string | undefined {
  if (!title || parts === 1) return title;
  return `${title} ${index + 1}`;
}

/**
 * Order `original`: every block becomes a chapter in the pasted order; a block larger than the
 * chapter size is split into "Title 1", "Title 2"… (untitled parts stay untitled). Blocks without
 * a word give no chapter.
 */
export function layoutBlocks(blocks: readonly ParsedBlock[], size: number): ChapterLayout[] {
  const chapters: ChapterLayout[] = [];
  for (const block of blocks) {
    const parts = chunk(block.entries, size);
    parts.forEach((entries, index) => {
      const title = partTitle(block.title, index, parts.length);
      chapters.push({ position: chapters.length + 1, ...(title ? { title } : {}), entries });
    });
  }
  return chapters;
}

function compareKeys(left: ParsedEntry, right: ParsedEntry): number {
  if (left.wordKey === right.wordKey) return 0;
  return left.wordKey < right.wordKey ? -1 : 1;
}

/**
 * Orders `alphabet` / `shuffle`: the words of all blocks in one sequence (by word key, or in the
 * deterministic order of `seed`), cut into untitled chapters.
 */
export function layoutMerged(
  blocks: readonly ParsedBlock[],
  size: number,
  order: 'alphabet' | 'shuffle',
  seed: string,
): ChapterLayout[] {
  const entries = blocks.flatMap((block) => block.entries);
  const ordered = order === 'alphabet' ? entries.sort(compareKeys) : seededShuffle(entries, seed);
  return chunk(ordered, size).map((part, index) => ({ position: index + 1, entries: part }));
}
