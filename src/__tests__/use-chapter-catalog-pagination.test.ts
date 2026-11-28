import { describe, expect, it } from 'bun:test';
import { createApp, nextTick } from 'vue';
import { createI18n } from 'vue-i18n';
import messages from 'src/i18n';
import ChapterCatalogPagination from 'src/components/novel/ChapterCatalogPagination.vue';
import {
  CHAPTERS_PER_CATALOG_PAGE,
  clampCatalogPage,
  getCatalogPageForChapterIndex,
  getCatalogPageCount,
  getChaptersForCatalogPage,
} from 'src/composables/book-details/useChapterCatalogPagination';
import type { Chapter } from 'src/models/novel';

const createChapters = (count: number): Chapter[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `chapter-${index + 1}`,
    title: `第 ${index + 1} 章`,
    content: [],
    createdAt: new Date(0),
    lastEdited: new Date(0),
  }));

describe('useChapterCatalogPagination', () => {
  it('固定每页展示 10 章并保留整卷中的真实索引', () => {
    const chapters = createChapters(25);

    expect(CHAPTERS_PER_CATALOG_PAGE).toBe(10);
    expect(getChaptersForCatalogPage(chapters, 2)).toEqual(
      chapters.slice(10, 20).map((chapter, offset) => ({ chapter, index: offset + 10 })),
    );
  });

  it('根据章节数量计算页数，空卷也保持第一页', () => {
    expect(getCatalogPageCount(0)).toBe(1);
    expect(getCatalogPageCount(10)).toBe(1);
    expect(getCatalogPageCount(11)).toBe(2);
    expect(getCatalogPageCount(1611)).toBe(162);
  });

  it('将跳页输入限制在有效页码范围内', () => {
    expect(clampCatalogPage(0, 25)).toBe(1);
    expect(clampCatalogPage(2, 25)).toBe(2);
    expect(clampCatalogPage(99, 25)).toBe(3);
    expect(clampCatalogPage(Number.NaN, 25)).toBe(1);
  });

  it('可以定位章节所在页', () => {
    expect(getCatalogPageForChapterIndex(0)).toBe(1);
    expect(getCatalogPageForChapterIndex(9)).toBe(1);
    expect(getCatalogPageForChapterIndex(10)).toBe(2);
    expect(getCatalogPageForChapterIndex(1610)).toBe(162);
  });

  it('分页控件支持下一页和直接跳页', async () => {
    const changedPages: number[] = [];
    const host = document.createElement('div');
    document.body.appendChild(host);
    const app = createApp(ChapterCatalogPagination, {
      page: 1,
      pageCount: 3,
      totalCount: 25,
      onChange: (page: number) => changedPages.push(page),
    });

    app.use(createI18n({ legacy: false, locale: 'zh-CN', messages }));
    app.mount(host);
    expect(host.textContent).toContain('1–10 / 25');
    expect(host.querySelectorAll('option')).toHaveLength(3);

    const nextButton = host.querySelector<HTMLButtonElement>('[aria-label="下一页"]');
    nextButton?.click();
    await nextTick();

    const pageSelect = host.querySelector<HTMLSelectElement>('select');
    if (pageSelect) {
      pageSelect.value = '3';
      pageSelect.dispatchEvent(new Event('change'));
    }
    await nextTick();

    expect(changedPages).toEqual([2, 3]);
    app.unmount();
    host.remove();
  });
});
