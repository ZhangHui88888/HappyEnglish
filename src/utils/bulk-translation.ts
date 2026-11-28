export type BulkTranslationScope = 'next' | 'volume' | 'selected' | 'all';

export interface BulkTranslationChapterOption {
  value: string;
  volumeId: string;
}

export function resolveBulkTranslationChapterIds(
  options: BulkTranslationChapterOption[],
  params: {
    scope: BulkTranslationScope;
    selectedChapterId: string | null;
    nextChapterCount: number;
    selectedChapterIds: string[];
  },
): string[] {
  if (options.length === 0) return [];
  const currentIndex = Math.max(
    options.findIndex((option) => option.value === params.selectedChapterId),
    0,
  );
  if (params.scope === 'all') return options.map((option) => option.value);
  if (params.scope === 'volume') {
    const volumeId = options[currentIndex]?.volumeId;
    return options
      .filter((option) => option.volumeId === volumeId)
      .map((option) => option.value);
  }
  if (params.scope === 'selected') {
    const selected = new Set(params.selectedChapterIds);
    return options.filter((option) => selected.has(option.value)).map((option) => option.value);
  }
  return options
    .slice(currentIndex, currentIndex + Math.max(1, params.nextChapterCount))
    .map((option) => option.value);
}
