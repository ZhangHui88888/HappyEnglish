import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import {
  usePracticeLabels,
  type PracticeLabels,
} from 'src/composables/practice/shared/usePracticeLabels';
import { makeSession } from './practice-fixtures';
import { mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

let mounted: MountedPractice | undefined;
afterEach(() => mounted?.unmount());

function labelsIn(locale: string): PracticeLabels {
  let labels: PracticeLabels | undefined;
  const Probe = defineComponent({
    setup() {
      labels = usePracticeLabels();
      return () => h('div');
    },
  });
  mounted = mountPractice(Probe, { locale });
  if (!labels) throw new Error('labels not created');
  return labels;
}

describe('usePracticeLabels', () => {
  it('names built-in books in the UI language and keeps custom titles', () => {
    const labels = labelsIn('zh-CN');
    expect(labels.bookTitle({ id: 1, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' })).toBe(
      '雅思词汇',
    );
    expect(labels.bookTitle({ id: 2, kind: 'custom', title: '我的词书' })).toBe('我的词书');
    expect(labels.bookTitle({ id: 3, kind: 'builtin', title: 'Fallback', builtinKey: 'xx' })).toBe(
      'Fallback',
    );
  });

  it('numbers chapters without a title', () => {
    const labels = labelsIn('zh-CN');
    expect(labels.chapterTitle({ position: 3 })).toBe('第 3 章');
    expect(labels.chapterTitle({ position: 3, title: '  ' })).toBe('第 3 章');
    expect(labels.chapterTitle({ position: 3, title: 'Unit 1' })).toBe('Unit 1');
    expect(labelsIn('en-US').chapterTitle({ position: 7 })).toBe('Chapter 7');
  });

  it('maps snake_case and kebab-case contract values to their labels', () => {
    const labels = labelsIn('zh-CN');
    expect(labels.modeLabel('listen_choice')).toBe('听音选义');
    expect(labels.modeLabel('walkman')).toBe('随身听');
    expect(labels.modeLabel('marking')).toBe('');
    expect(labels.kindLabel('review')).toBe('复习');
    expect(labels.sectionLabel('vocab-test')).toBe('词汇量测试');
    expect(labels.sectionLabel('vocabulary')).toBe('阅读词库');
  });

  it('builds session titles from book and chapter, material, or kind', () => {
    const labels = labelsIn('zh-CN');
    const chapterSession = makeSession({
      book: { id: 1, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' },
      chapter: { id: 9, position: 2 },
    });
    expect(labels.sessionTitle(chapterSession)).toBe('雅思词汇 · 第 2 章');

    const review = makeSession({ kind: 'review', title: '' });
    delete review.book;
    delete review.chapter;
    expect(labels.sessionTitle(review)).toBe('复习');

    const listening = makeSession({ kind: 'listening', material: { id: 4, title: 'Story' } });
    delete listening.book;
    delete listening.chapter;
    expect(labels.sessionTitle(listening)).toBe('Story');
  });
});
