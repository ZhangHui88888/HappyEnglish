import { computed, onUnmounted, ref, watch, type Ref } from 'vue';
import { useAIModelsStore } from 'src/stores/ai-models';
import { ChapterService } from 'src/services/chapter-service';
import { useToastWithHistory } from 'src/composables/useToastHistory';
import type { Chapter, Novel, Paragraph } from 'src/models/novel';
import type { ChapterTranslationRunResult } from './useChapterTranslation';

export type BulkTranslationJobStatus =
  | 'running'
  | 'paused'
  | 'completed'
  | 'completed_with_errors'
  | 'cancelled';

export type BulkTranslationChapterStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'skipped'
  | 'failed';

export interface BulkTranslationChapterItem {
  chapterId: string;
  title: string;
  status: BulkTranslationChapterStatus;
  translatedParagraphCount: number;
  error?: string;
}

export interface BulkTranslationJob {
  id: string;
  bookId: string;
  bookTitle: string;
  status: BulkTranslationJobStatus;
  chapters: BulkTranslationChapterItem[];
  currentChapterId: string | null;
  createdAt: number;
  updatedAt: number;
}

type TranslateChapter = (
  chapter: Chapter,
  paragraphs: Paragraph[],
) => Promise<ChapterTranslationRunResult>;

interface BulkTranslationOptions {
  book: Ref<Novel | undefined>;
  translateChapter: TranslateChapter;
  cancelChapter: (chapterId?: string) => void;
  refreshTranslationProgress: () => Promise<void>;
}

const STORAGE_PREFIX = 'tsukuyomi:bulk-translation:';

const chapterTitle = (chapter: Chapter): string =>
  typeof chapter.title === 'string' ? chapter.title : chapter.title.original;

const storageAvailable = (): boolean => typeof localStorage !== 'undefined';

function saveJob(bookId: string, job: BulkTranslationJob | null): void {
  if (!storageAvailable()) return;
  const key = `${STORAGE_PREFIX}${bookId}`;
  if (job) {
    localStorage.setItem(key, JSON.stringify(job));
  } else {
    localStorage.removeItem(key);
  }
}

export function normalizeRestoredBulkTranslationJob(
  restored: BulkTranslationJob,
): BulkTranslationJob {
  if (restored.status !== 'running') return restored;
  return {
    ...restored,
    status: 'paused',
    currentChapterId: null,
    chapters: restored.chapters.map((item) =>
      item.status === 'running' ? { ...item, status: 'pending' } : item,
    ),
    updatedAt: Date.now(),
  };
}

function restoreJob(bookId: string): BulkTranslationJob | null {
  if (!storageAvailable()) return null;
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${bookId}`);
    if (!raw) return null;
    const restored = JSON.parse(raw) as BulkTranslationJob;
    if (restored.bookId !== bookId || !Array.isArray(restored.chapters)) return null;

    return normalizeRestoredBulkTranslationJob(restored);
  } catch (error) {
    console.warn('[BulkTranslation] 无法恢复批量任务:', error);
    return null;
  }
}

function findChapter(book: Novel, chapterId: string): Chapter | undefined {
  for (const volume of book.volumes ?? []) {
    const chapter = volume.chapters?.find((item) => item.id === chapterId);
    if (chapter) return chapter;
  }
  return undefined;
}

export function useBulkChapterTranslation(options: BulkTranslationOptions) {
  const toast = useToastWithHistory();
  const aiModelsStore = useAIModelsStore();
  const job = ref<BulkTranslationJob | null>(null);
  const loadedBookId = ref<string | null>(null);
  let runnerActive = false;
  let runnerVersion = 0;

  const completedCount = computed(
    () => job.value?.chapters.filter((item) => item.status === 'completed').length ?? 0,
  );
  const skippedCount = computed(
    () => job.value?.chapters.filter((item) => item.status === 'skipped').length ?? 0,
  );
  const failedCount = computed(
    () => job.value?.chapters.filter((item) => item.status === 'failed').length ?? 0,
  );
  const finishedCount = computed(
    () => completedCount.value + skippedCount.value + failedCount.value,
  );
  const totalCount = computed(() => job.value?.chapters.length ?? 0);
  const progressPercent = computed(() =>
    totalCount.value === 0 ? 0 : Math.round((finishedCount.value / totalCount.value) * 100),
  );
  const currentChapter = computed(() =>
    job.value?.chapters.find((item) => item.chapterId === job.value?.currentChapterId),
  );
  const hasActiveJob = computed(
    () => job.value?.status === 'running' || job.value?.status === 'paused',
  );

  watch(
    () => options.book.value?.id,
    (bookId) => {
      if (!bookId || loadedBookId.value === bookId) return;
      loadedBookId.value = bookId;
      job.value = restoreJob(bookId);
      if (job.value?.status === 'paused') saveJob(bookId, job.value);
    },
    { immediate: true },
  );

  watch(
    job,
    (value) => {
      const bookId = value?.bookId ?? loadedBookId.value;
      if (bookId) saveJob(bookId, value);
    },
    { deep: true },
  );

  const finishRun = async (): Promise<void> => {
    if (!job.value) return;
    job.value.currentChapterId = null;
    job.value.status = failedCount.value > 0 ? 'completed_with_errors' : 'completed';
    job.value.updatedAt = Date.now();
    await options.refreshTranslationProgress();
    toast.add({
      severity: failedCount.value > 0 ? 'warn' : 'success',
      summary: failedCount.value > 0 ? '批量翻译已结束' : '批量翻译完成',
      detail:
        failedCount.value > 0
          ? `完成 ${completedCount.value} 章，跳过 ${skippedCount.value} 章，失败 ${failedCount.value} 章`
          : `完成 ${completedCount.value} 章，跳过 ${skippedCount.value} 章`,
      life: 5000,
    });
  };

  const executeChapter = async (chapter: Chapter): Promise<ChapterTranslationRunResult> => {
    try {
      const loadedChapter = await ChapterService.loadChapterContent(chapter);
      return await options.translateChapter(loadedChapter, loadedChapter.content ?? []);
    } catch (error) {
      return {
        status: 'failed',
        translatedParagraphCount: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  };

  const applyChapterResult = (
    item: BulkTranslationChapterItem,
    result: ChapterTranslationRunResult,
  ): void => {
    item.translatedParagraphCount += result.translatedParagraphCount;
    switch (result.status) {
      case 'completed':
        item.status = 'completed';
        break;
      case 'skipped':
        item.status = 'skipped';
        break;
      case 'cancelled':
        item.status = 'pending';
        break;
      case 'failed':
        item.status = 'failed';
        item.error = result.error ?? '翻译失败';
        break;
    }
  };

  const processQueueItem = async (
    item: BulkTranslationChapterItem,
    version: number,
  ): Promise<'continue' | 'stop'> => {
    const latestBook = options.book.value;
    const chapter = latestBook ? findChapter(latestBook, item.chapterId) : undefined;
    if (!chapter) {
      item.status = 'failed';
      item.error = '章节不存在';
      if (job.value) job.value.updatedAt = Date.now();
      return 'continue';
    }

    item.status = 'running';
    delete item.error;
    job.value!.currentChapterId = item.chapterId;
    job.value!.updatedAt = Date.now();
    const result = await executeChapter(chapter);

    if (!job.value || version !== runnerVersion) return 'stop';
    const latestStatus = job.value.status as BulkTranslationJobStatus;
    if (latestStatus === 'paused') {
      item.status = 'pending';
      job.value.currentChapterId = null;
      job.value.updatedAt = Date.now();
      return 'stop';
    }
    if (latestStatus === 'cancelled') return 'stop';

    applyChapterResult(item, result);
    job.value.currentChapterId = null;
    job.value.updatedAt = Date.now();
    return 'continue';
  };

  const runQueue = async (): Promise<void> => {
    if (runnerActive || !job.value || job.value.status !== 'running') return;
    const book = options.book.value;
    if (!book || book.id !== job.value.bookId) return;
    runnerActive = true;
    const version = ++runnerVersion;

    try {
      while (job.value?.status === 'running' && version === runnerVersion) {
        const item = job.value.chapters.find((chapter) => chapter.status === 'pending');
        if (!item) {
          await finishRun();
          return;
        }
        if ((await processQueueItem(item, version)) === 'stop') return;
      }
    } finally {
      runnerActive = false;
    }
  };

  const requestRun = (): void => {
    const requestedJobId = job.value?.id;
    if (!requestedJobId) return;
    void (async () => {
      while (runnerActive) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      if (job.value?.id === requestedJobId && job.value.status === 'running') {
        await runQueue();
      }
    })();
  };

  const start = (chapterIds: string[]): boolean => {
    const currentBook = options.book.value;
    if (!currentBook || chapterIds.length === 0) return false;
    if (hasActiveJob.value) {
      toast.add({
        severity: 'warn',
        summary: '已有批量任务',
        detail: '请先完成或取消当前批量翻译任务',
        life: 3500,
      });
      return false;
    }
    if (!aiModelsStore.getModelForTask('translation', currentBook)) {
      toast.add({
        severity: 'error',
        summary: '无法开始批量翻译',
        detail: '未找到可用的翻译模型，请先在翻译设置中配置',
        life: 4000,
      });
      return false;
    }

    const uniqueIds = [...new Set(chapterIds)];
    const chapters = uniqueIds
      .map((chapterId) => findChapter(currentBook, chapterId))
      .filter((chapter): chapter is Chapter => Boolean(chapter))
      .map((chapter) => ({
        chapterId: chapter.id,
        title: chapterTitle(chapter),
        status: 'pending' as const,
        translatedParagraphCount: 0,
      }));
    if (chapters.length === 0) return false;

    const now = Date.now();
    job.value = {
      id: `bulk-${now}-${Math.random().toString(36).slice(2, 8)}`,
      bookId: currentBook.id,
      bookTitle: currentBook.title,
      status: 'running',
      chapters,
      currentChapterId: null,
      createdAt: now,
      updatedAt: now,
    };
    toast.add({
      severity: 'info',
      summary: '批量翻译已开始',
      detail: `已加入 ${chapters.length} 个章节，将按顺序在后台翻译`,
      life: 3500,
    });
    requestRun();
    return true;
  };

  const pause = (): void => {
    if (!job.value || job.value.status !== 'running') return;
    job.value.status = 'paused';
    job.value.updatedAt = Date.now();
    if (job.value.currentChapterId) options.cancelChapter(job.value.currentChapterId);
  };

  const resume = (): void => {
    if (!job.value || job.value.status !== 'paused') return;
    job.value.status = 'running';
    job.value.updatedAt = Date.now();
    requestRun();
  };

  const stopActiveRun = (status: 'paused' | 'cancelled'): void => {
    if (!job.value) return;
    const currentChapterId = job.value.currentChapterId;
    job.value.status = status;
    job.value.currentChapterId = null;
    job.value.chapters = job.value.chapters.map((item) =>
      item.status === 'running' ? { ...item, status: 'pending' } : item,
    );
    job.value.updatedAt = Date.now();
    runnerVersion++;
    if (currentChapterId) options.cancelChapter(currentChapterId);
  };

  const cancel = (): void => {
    if (!job.value || (job.value.status !== 'running' && job.value.status !== 'paused')) return;
    stopActiveRun('cancelled');
  };

  const retryFailures = (): void => {
    if (!job.value || failedCount.value === 0) return;
    job.value.chapters = job.value.chapters.map((item) => {
      if (item.status !== 'failed') return item;
      const retried: BulkTranslationChapterItem = { ...item, status: 'pending' };
      delete retried.error;
      return retried;
    });
    job.value.status = 'running';
    job.value.updatedAt = Date.now();
    requestRun();
  };

  const dismiss = (): void => {
    if (!job.value || job.value.status === 'running') return;
    const bookId = job.value.bookId;
    job.value = null;
    saveJob(bookId, null);
  };

  onUnmounted(() => {
    if (job.value?.status !== 'running') return;
    stopActiveRun('paused');
  });

  return {
    job,
    completedCount,
    skippedCount,
    failedCount,
    finishedCount,
    totalCount,
    progressPercent,
    currentChapter,
    hasActiveJob,
    start,
    pause,
    resume,
    cancel,
    retryFailures,
    dismiss,
  };
}
