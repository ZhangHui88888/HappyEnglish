import { effectScope, ref, shallowRef, watch, type Ref } from 'vue';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { WordChapterRef } from 'src/models/practice';
import { generatePracticeExamples } from 'src/services/ai/tasks/practice-example-service';
import type { AIModel } from 'src/services/ai/types/ai-model';
import { PracticeApi } from 'src/services/practice-api';
import type { PracticeRun } from 'src/services/practice/shared/active-runs';
import { isCancelledError } from 'src/utils/is-cancelled-error';
import { createAiActivity, type AiActivity } from './ai-activity';
import { exampleInputs, exampleRequest, inBatches } from './example-batches';
import {
  loadExamplesChapter,
  sameChapters,
  sameTarget,
  type ExamplesChapter,
  type ExamplesTarget,
} from './examples-chapter';

/**
 * The AI example-sentence section of the stories view as a run (SPEC rule 18): the chosen
 * chapter, its words without an example, and the batch job that writes and saves examples
 * for them survive a layout switch of the page.
 */

export interface ExamplesProgress {
  batch: number;
  batches: number;
  /** Words whose batch is finished. */
  done: number;
  total: number;
}

export type ExamplesOutcome = 'done' | 'cancelled' | 'failed';

export interface ExamplesResult {
  saved: number;
  /** Words that got no example (none usable from the model, or skipped by the server). */
  skipped: number;
  outcome: ExamplesOutcome;
}

export interface ExamplesRun extends PracticeRun {
  /** Selection of the chapter picker. */
  bookId: Readonly<Ref<number | undefined>>;
  chapters: Readonly<Ref<WordChapterRef[]>>;
  /** The chapter the section works on: picked, or asked for by the URL. */
  target: Readonly<Ref<ExamplesTarget | undefined>>;
  chapter: AsyncResource<ExamplesChapter>;
  running: Readonly<Ref<boolean>>;
  progress: Readonly<Ref<ExamplesProgress>>;
  result: Readonly<Ref<ExamplesResult | undefined>>;
  failure: Readonly<Ref<unknown>>;
  activity: AiActivity;
  setBookId: (bookId: number | undefined) => void;
  setChapters: (chapters: WordChapterRef[]) => void;
  /** Opens a chapter by id; the picker shows it once its words are loaded. */
  select: (target: ExamplesTarget) => void;
  /** Writes and saves examples for the missing words, batch after batch, until done or cancelled. */
  start: (model: AIModel) => Promise<void>;
  cancel: () => void;
}

const NOTHING_SAVED = { saved: 0, skipped: 0 };

function createExamplesState() {
  const target = ref<ExamplesTarget>();
  const state = {
    bookId: ref<number>(),
    chapters: ref<WordChapterRef[]>([]),
    target,
    chapter: useAsyncResource(
      () =>
        target.value
          ? loadExamplesChapter(target.value)
          : Promise.reject(new Error('No chapter chosen')),
      { immediate: false },
    ),
    progress: ref<ExamplesProgress>({ batch: 0, batches: 0, done: 0, total: 0 }),
    result: shallowRef<ExamplesResult>(),
    failure: shallowRef<unknown>(),
    activity: createAiActivity(),
  };
  // Show the loaded chapter in the picker (a chapter asked for by the URL is known by id only).
  watch(state.chapter.data, (loaded) => {
    if (!loaded || target.value?.chapterId !== loaded.chapter.id) return;
    state.bookId.value = loaded.book.id;
    state.chapters.value = [loaded.chapter];
  });
  return state;
}

export function createExamplesRun(): ExamplesRun {
  const scope = effectScope(true);
  const state = scope.run(createExamplesState);
  if (!state) throw new Error('The example-sentence section could not be created.');
  const { bookId, chapters, target, chapter, progress, result, failure, activity } = state;
  const running = activity.running;
  let disposed = false;

  const applyTarget = (next: ExamplesTarget | undefined): void => {
    target.value = next;
    result.value = undefined;
    failure.value = undefined;
    if (next) void chapter.reload();
  };

  const syncTarget = (): void => {
    const chapterId = chapters.value[0]?.id;
    const next =
      bookId.value !== undefined && chapterId !== undefined
        ? { bookId: bookId.value, chapterId }
        : undefined;
    if (!sameTarget(next, target.value)) applyTarget(next);
  };

  // The picker may echo the values it was given; only real changes move the section.
  const setBookId = (next: number | undefined): void => {
    if (running.value || next === bookId.value) return;
    bookId.value = next;
    chapters.value = [];
    syncTarget();
  };

  const setChapters = (next: WordChapterRef[]): void => {
    if (running.value || sameChapters(next, chapters.value)) return;
    chapters.value = next;
    syncTarget();
  };

  const select = (next: ExamplesTarget): void => {
    if (running.value) return;
    bookId.value = next.bookId;
    chapters.value = [];
    applyTarget(next);
  };

  const start = async (model: AIModel): Promise<void> => {
    const words = chapter.data.value?.missing ?? [];
    if (running.value || words.length === 0) return;
    const batches = inBatches(words, PRACTICE_LIMITS.aiExampleWords);
    const totals = { ...NOTHING_SAVED };
    let outcome: ExamplesOutcome = 'done';
    progress.value = { batch: 0, batches: batches.length, done: 0, total: words.length };
    result.value = undefined;
    failure.value = undefined;
    const options = activity.begin();
    try {
      for (const [index, batch] of batches.entries()) {
        if (options.signal.aborted) break;
        progress.value = { ...progress.value, batch: index + 1 };
        const examples = await generatePracticeExamples(batch.map(exampleRequest), model, options);
        const counts =
          examples.length > 0
            ? await PracticeApi.saveExamples(exampleInputs(examples, batch))
            : NOTHING_SAVED;
        totals.saved += counts.saved;
        totals.skipped += counts.skipped + batch.length - examples.length;
        progress.value = { ...progress.value, done: progress.value.done + batch.length };
      }
      if (progress.value.done < words.length) outcome = 'cancelled';
    } catch (error) {
      outcome = isCancelledError(error) ? 'cancelled' : 'failed';
      if (outcome === 'failed') failure.value = error;
    } finally {
      activity.end();
      result.value = { ...totals, outcome };
      // The counts of missing examples changed.
      if (!disposed) void chapter.reload();
    }
  };

  const dispose = (): void => {
    disposed = true;
    activity.cancel();
    activity.end();
    scope.stop();
  };

  return {
    bookId,
    chapters,
    target,
    chapter,
    running,
    progress,
    result,
    failure,
    activity,
    setBookId,
    setChapters,
    select,
    start,
    cancel: activity.cancel,
    dispose,
  };
}
