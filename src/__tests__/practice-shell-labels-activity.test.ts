import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import {
  usePracticeLabels,
  type PracticeLabels,
} from 'src/composables/practice/shared/usePracticeLabels';
import type { PracticeSession } from 'src/models/practice';
import { readTypingSource } from 'src/services/practice/typing/typing-source';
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
  mounted?.unmount();
  mounted = mountPractice(Probe, { locale });
  if (!labels) throw new Error('labels not created');
  return labels;
}

/** An activity session as `GET /sessions` returns it: no book, no chapter. */
function activity(overrides: Partial<PracticeSession>): PracticeSession {
  const session = makeSession(overrides);
  delete session.book;
  delete session.chapter;
  delete session.chapterPosition;
  return session;
}

const CHAPTER_SOURCE = {
  type: 'chapter',
  bookId: 181,
  builtinKey: 'ielts',
  bookTitle: 'IELTS',
  chapterId: 70,
  chapterPosition: 1,
};

describe('usePracticeLabels: activity session titles in the current UI language', () => {
  it('names a drill by its type, also a row stored in another language', () => {
    const drill = activity({ kind: 'drill', mode: 'dates', title: '日期与时间' });
    expect(labelsIn('en-US').sessionTitle(drill)).toBe('Dates and times');
    expect(labelsIn('de-DE').sessionTitle(drill)).toBe('Daten und Uhrzeiten');
    // An unknown drill keeps its stored title.
    expect(labelsIn('en-US').sessionTitle({ ...drill, mode: 'colours' })).toBe('日期与时间');
  });

  it('names a typing run by its stored source', () => {
    const labels = labelsIn('en-US');
    const run = (meta: Record<string, unknown>, title: string): PracticeSession =>
      activity({ kind: 'typing', mode: 'normal', title, meta });

    expect(labels.sessionTitle(run({ source: { type: 'custom' } }, '自定义单词'))).toBe(
      'Custom words',
    );
    expect(labels.sessionTitle(run({ source: { type: 'errors' } }, '错词'))).toBe('Mistake words');
    expect(labels.sessionTitle(run({ source: CHAPTER_SOURCE }, '雅思词汇 · 第 1 章'))).toBe(
      'IELTS vocabulary · Chapter 1',
    );
    const custom = { ...CHAPTER_SOURCE, builtinKey: undefined, bookTitle: 'My words' };
    expect(
      labels.sessionTitle(run({ source: { ...custom, chapterTitle: 'Unit 3' } }, 'x · y')),
    ).toBe('My words · Unit 3');
  });

  it('prefers the material’s current title for a typing run of a listening material', () => {
    const run = activity({
      kind: 'typing',
      title: 'Old title',
      material: { id: 12, title: 'Renamed material' },
      meta: { source: { type: 'material', materialId: 12, title: 'Old title' } },
    });
    expect(labelsIn('en-US').sessionTitle(run)).toBe('Renamed material');
  });

  it('keeps the stored title of older runs without a source, or with a broken one', () => {
    const labels = labelsIn('en-US');
    const old = activity({ kind: 'typing', title: '自定义单词', meta: { wpm: 30 } });
    expect(labels.sessionTitle(old)).toBe('自定义单词');
    const broken = { ...old, meta: { source: { type: 'chapter', bookId: 'x' } } };
    expect(labels.sessionTitle(broken)).toBe('自定义单词');
    expect(labels.sessionTitle({ ...old, title: '' })).toBe('Typing practice');
  });

  it('reads only well-formed sources back', () => {
    expect(readTypingSource({ source: { type: 'custom' } })).toEqual({ type: 'custom' });
    expect(readTypingSource({ source: { ...CHAPTER_SOURCE, chapterTitle: 7 } })).toEqual(
      CHAPTER_SOURCE,
    );
    expect(readTypingSource({ source: { type: 'material', materialId: 3 } })).toBeUndefined();
    expect(readTypingSource({ source: 'custom' })).toBeUndefined();
    expect(readTypingSource({})).toBeUndefined();
  });
});
