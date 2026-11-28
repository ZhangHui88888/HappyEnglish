import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { Component } from 'vue';
import ChapterToolbar from 'src/components/novel/ChapterToolbar.vue';
import ChapterToolbarTablet from 'src/components/novel/ChapterToolbarTablet.vue';
import type { Chapter, Novel } from 'src/models/novel';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const CREATED = new Date('2026-11-01T12:00:00.000Z');
const BOOK: Novel = { id: 'book-1', title: 'A novel', lastEdited: CREATED, createdAt: CREATED };
const CHAPTER: Chapter = {
  id: 'chapter-7',
  title: 'Chapter seven',
  lastEdited: CREATED,
  createdAt: CREATED,
};

/** Props both reader toolbars require, besides the book and the chapter. */
const SHARED_PROPS = {
  canUndo: false,
  canRedo: false,
  isTranslationClickLocked: false,
  selectedChapterParagraphs: [],
  usedTermCount: 0,
  usedCharacterCount: 0,
  usedMemoryCount: 0,
  translationStatus: { hasNone: true, hasAll: false },
  translationButtonLabel: '翻译本章',
  translationButtonMenuItems: [],
  isTranslatingChapter: false,
  isPolishingChapter: false,
  isSearchVisible: false,
};

const DESKTOP_PROPS = {
  undoDescription: null,
  redoDescription: null,
  editMode: 'preview',
  editModeOptions: [],
  isSmallScreen: false,
};
const TABLET_PROPS = { translatedCharCount: 0, modelName: 'Model' };

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn');
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  // Neither a missing i18n key ([intlify]) nor a Vue warning.
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

function mountToolbar(
  component: Component,
  props: object,
  options: { locale?: string; chapter?: Chapter | null } = {},
): MountedPractice {
  const result = mountPractice(component, {
    route: { path: '/books/book-1' },
    ...(options.locale ? { locale: options.locale } : {}),
    props: {
      ...SHARED_PROPS,
      ...props,
      book: BOOK,
      selectedChapter: options.chapter === undefined ? CHAPTER : options.chapter,
    },
  });
  mounted.push(result);
  return result;
}

describe('ChapterToolbar: intensive listening button', () => {
  const listeningButton = (host: HTMLElement) =>
    host.querySelector<HTMLButtonElement>('button.reader-listening-button');

  it('sits among the tools, not in the primary row it would push buttons out of (M-01)', () => {
    const { host } = mountToolbar(ChapterToolbar, DESKTOP_PROPS);

    expect(host.querySelector('.chapter-toolbar-primary .reader-listening-button')).toBeNull();
    expect(
      host.querySelector('.chapter-toolbar-secondary .reader-listening-button'),
    ).not.toBeNull();
  });

  it('opens the listening view for the current chapter', async () => {
    const { host, push } = mountToolbar(ChapterToolbar, DESKTOP_PROPS);
    const button = listeningButton(host);

    expect(button?.getAttribute('aria-label')).toBe('Intensive listening: practice this chapter');
    button?.click();
    await flushPromises();

    expect(push).toHaveBeenCalledWith('/practice/listening?book=book-1&chapter=chapter-7');
  });

  it('is disabled while no chapter is selected', async () => {
    const { host, push } = mountToolbar(ChapterToolbar, DESKTOP_PROPS, { chapter: null });
    const button = listeningButton(host);

    expect(button?.disabled).toBe(true);
    button?.click();
    await flushPromises();

    expect(push).not.toHaveBeenCalled();
  });

  it('uses the UI language for its label', () => {
    const { host } = mountToolbar(ChapterToolbar, DESKTOP_PROPS, { locale: 'zh-CN' });

    expect(listeningButton(host)?.getAttribute('title')).toBe('精听：练习本章');
  });
});

describe('ChapterToolbarTablet: intensive listening in the overflow menu', () => {
  /** Opens the "more" menu and returns the listening entry. */
  async function listeningItem(host: HTMLElement): Promise<HTMLElement | null> {
    host.querySelector<HTMLButtonElement>('button[title="更多操作"]')?.click();
    await flushPromises();
    return document.body.querySelector<HTMLElement>('.reader-listening-item');
  }

  it('keeps the crowded header free and opens the listening view from the menu (M-01)', async () => {
    const { host, push } = mountToolbar(ChapterToolbarTablet, TABLET_PROPS);
    expect(host.querySelector('.ctt-actions .reader-listening-button')).toBeNull();

    const item = await listeningItem(host);
    expect(item?.textContent).toContain('Intensive listening: practice this chapter');
    item?.querySelector<HTMLElement>('.p-menu-item-content')?.click();
    await flushPromises();

    expect(push).toHaveBeenCalledWith('/practice/listening?book=book-1&chapter=chapter-7');
  });

  it('is disabled while no chapter is selected', async () => {
    const { host, push } = mountToolbar(ChapterToolbarTablet, TABLET_PROPS, { chapter: null });

    const item = await listeningItem(host);
    expect(item?.getAttribute('aria-disabled')).toBe('true');
    item?.querySelector<HTMLElement>('.p-menu-item-content')?.click();
    await flushPromises();

    expect(push).not.toHaveBeenCalled();
  });

  it('uses the UI language for its label', async () => {
    const { host } = mountToolbar(ChapterToolbarTablet, TABLET_PROPS, { locale: 'zh-CN' });

    expect((await listeningItem(host))?.textContent).toContain('精听：练习本章');
  });
});
