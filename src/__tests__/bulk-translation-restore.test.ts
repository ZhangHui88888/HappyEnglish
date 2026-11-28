import { describe, expect, it, vi } from 'vitest';
import {
  normalizeRestoredBulkTranslationJob,
  type BulkTranslationJob,
} from 'src/composables/book-details/useBulkChapterTranslation';

const createJob = (): BulkTranslationJob => ({
  id: 'job-1',
  bookId: 'book-1',
  bookTitle: '测试书籍',
  status: 'running',
  currentChapterId: 'c2',
  createdAt: 10,
  updatedAt: 20,
  chapters: [
    { chapterId: 'c1', title: '第一章', status: 'completed', translatedParagraphCount: 8 },
    { chapterId: 'c2', title: '第二章', status: 'running', translatedParagraphCount: 3 },
    { chapterId: 'c3', title: '第三章', status: 'pending', translatedParagraphCount: 0 },
  ],
});

describe('normalizeRestoredBulkTranslationJob', () => {
  it('刷新后把运行中的任务恢复为可续跑的暂停状态', () => {
    vi.spyOn(Date, 'now').mockReturnValue(99);
    const restored = normalizeRestoredBulkTranslationJob(createJob());

    expect(restored.status).toBe('paused');
    expect(restored.currentChapterId).toBeNull();
    expect(restored.chapters.map((chapter) => chapter.status)).toEqual([
      'completed',
      'pending',
      'pending',
    ]);
    expect(restored.updatedAt).toBe(99);
    vi.restoreAllMocks();
  });

  it('已结束任务保持原状态', () => {
    const completed = { ...createJob(), status: 'completed' as const };
    expect(normalizeRestoredBulkTranslationJob(completed)).toBe(completed);
  });
});
