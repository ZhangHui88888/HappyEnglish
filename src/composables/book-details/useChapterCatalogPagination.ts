import { computed, ref, watch, type ComputedRef } from 'vue';
import type { Chapter, Volume } from 'src/models/novel';

export const CHAPTERS_PER_CATALOG_PAGE = 10;

export interface CatalogChapterItem {
  chapter: Chapter;
  index: number;
}

export const getCatalogPageCount = (chapterCount: number): number =>
  Math.max(1, Math.ceil(chapterCount / CHAPTERS_PER_CATALOG_PAGE));

export const clampCatalogPage = (page: number, chapterCount: number): number => {
  if (!Number.isFinite(page)) return 1;
  return Math.min(Math.max(1, Math.trunc(page)), getCatalogPageCount(chapterCount));
};

export const getCatalogPageForChapterIndex = (chapterIndex: number): number =>
  Math.max(1, Math.floor(Math.max(0, chapterIndex) / CHAPTERS_PER_CATALOG_PAGE) + 1);

export const getChaptersForCatalogPage = (
  chapters: Chapter[],
  page: number,
): CatalogChapterItem[] => {
  const currentPage = clampCatalogPage(page, chapters.length);
  const startIndex = (currentPage - 1) * CHAPTERS_PER_CATALOG_PAGE;
  return chapters
    .slice(startIndex, startIndex + CHAPTERS_PER_CATALOG_PAGE)
    .map((chapter, offset) => ({ chapter, index: startIndex + offset }));
};

export function useChapterCatalogPagination(
  volumes: ComputedRef<Volume[]>,
  selectedChapterId: ComputedRef<string | null>,
) {
  const catalogPages = ref<Record<string, number>>({});

  const volumeSignature = computed(() =>
    volumes.value.map((volume) => `${volume.id}:${volume.chapters?.length ?? 0}`).join('|'),
  );

  const catalogPageForVolume = (volumeId: string): number => catalogPages.value[volumeId] ?? 1;

  const catalogPageCount = (volume: Volume): number =>
    getCatalogPageCount(volume.chapters?.length ?? 0);

  const setCatalogPage = (volumeId: string, page: number): void => {
    const volume = volumes.value.find((candidate) => candidate.id === volumeId);
    const chapterCount = volume?.chapters?.length ?? 0;
    catalogPages.value = {
      ...catalogPages.value,
      [volumeId]: clampCatalogPage(page, chapterCount),
    };
  };

  const catalogChapters = (volume: Volume): CatalogChapterItem[] =>
    getChaptersForCatalogPage(volume.chapters ?? [], catalogPageForVolume(volume.id));

  const syncCatalogPages = (): void => {
    const nextPages: Record<string, number> = {};
    for (const volume of volumes.value) {
      nextPages[volume.id] = clampCatalogPage(
        catalogPageForVolume(volume.id),
        volume.chapters?.length ?? 0,
      );

      if (!selectedChapterId.value || !volume.chapters) continue;
      const selectedIndex = volume.chapters.findIndex(
        (chapter) => chapter.id === selectedChapterId.value,
      );
      if (selectedIndex >= 0) {
        nextPages[volume.id] = getCatalogPageForChapterIndex(selectedIndex);
      }
    }
    catalogPages.value = nextPages;
  };

  watch([volumeSignature, selectedChapterId], syncCatalogPages, { immediate: true });

  return {
    catalogPageForVolume,
    catalogPageCount,
    catalogChapters,
    setCatalogPage,
  };
}
