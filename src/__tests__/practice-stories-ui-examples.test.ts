import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';
import { makePracticeWord } from './practice-fixtures';
import PracticeStoriesView from 'src/pages/practice-page/views/PracticeStoriesView.vue';
import {
  STORY_EXAMPLES_RUN,
  STORY_WRITER_RUN,
} from 'src/pages/practice-page/stories/useStoriesRuns';
import type { PracticeWord, WordChapterRef } from 'src/models/practice';
import { resolvePracticeModel } from 'src/services/ai/tasks/practice-ai-task';
import type { PracticeAiOptions } from 'src/services/ai/tasks/practice-ai-task';
import {
  generatePracticeExamples,
  type GeneratedPracticeExample,
  type PracticeExampleRequest,
} from 'src/services/ai/tasks/practice-example-service';
import type { AIModel } from 'src/services/ai/types/ai-model';
import { PracticeApi } from 'src/services/practice-api';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { releaseRun } from 'src/services/practice/shared/active-runs';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
vi.mock('src/services/ai/tasks/practice-ai-task', () => ({ resolvePracticeModel: vi.fn() }));
vi.mock('src/services/ai/tasks/practice-story-service', () => ({ generatePracticeStory: vi.fn() }));
vi.mock('src/services/ai/tasks/practice-example-service', () => ({
  generatePracticeExamples: vi.fn(),
}));
// The real picker belongs to books-ui; this stand-in shows what it was given and emits choices.
vi.mock('src/components/practice/PracticeChapterPicker.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'ChapterPickerStub',
      props: {
        bookId: { type: Number, default: undefined },
        chapters: { type: Array, default: () => [] },
      },
      emits: ['update:bookId', 'update:chapters'],
      setup(props, { emit }) {
        return () =>
          h('div', { class: 'picker-stub' }, [
            h('span', { class: 'picker-stub__book' }, String(props.bookId ?? '')),
            h('span', { class: 'picker-stub__chapters' }, JSON.stringify(props.chapters)),
            h('button', {
              class: 'picker-stub__pick-book',
              onClick: () => emit('update:bookId', 2),
            }),
            h('button', {
              class: 'picker-stub__pick-chapter',
              onClick: () => emit('update:chapters', [{ id: 201, position: 4 }]),
            }),
          ]);
      },
    }),
  };
});

const MODEL = { name: 'Test Model' } as AIModel;
const CHAPTER: WordChapterRef = { id: 101, position: 1 };

let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

function chapterWords(count: number): PracticeWord[] {
  return Array.from({ length: count }, (_unused, index) => {
    const headword = `word${String(index + 1)}`;
    return makePracticeWord({ headword, wordKey: headword });
  });
}

/** The chapter has `total` words; the first `missing` of them have no example. */
function serveChapter(total: number, missing: number, chapter: WordChapterRef = CHAPTER): void {
  const words = chapterWords(total);
  vi.mocked(PracticeApi.getChapterWords).mockResolvedValue({
    book: { id: 1, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' },
    chapter,
    words,
  });
  vi.mocked(PracticeApi.listMissingExamples).mockResolvedValue({
    wordKeys: words.slice(0, missing).map((word) => word.wordKey),
  });
}

/** One valid example per requested word, like a well-behaved model. */
function examplesFor(requests: PracticeExampleRequest[]): GeneratedPracticeExample[] {
  return requests.map(({ word }) => ({
    word,
    en: `The ${word} is here.`,
    zh: `${word} 在这里。`,
    match: word,
  }));
}

async function mountView(query: Record<string, string> = { examples: '1:101' }) {
  mounted = mountPractice(PracticeStoriesView, { route: { path: '/practice/stories', query } });
  await flushPromises();
  return mounted;
}

const section = (): HTMLElement => {
  const found = mounted?.host.querySelector<HTMLElement>('.story-examples-section');
  if (!found) throw new Error('No example section');
  return found;
};

/** The sections of the view in page order, by their own class. */
const panelOrder = (): string[] =>
  [...(mounted?.host.querySelectorAll('.practice-stories__panel') ?? [])].map(
    (item) => item.classList[0] ?? '',
  );

function button(label: string): HTMLButtonElement {
  const found = [...section().querySelectorAll('button')].find((item) =>
    item.textContent?.includes(label),
  );
  if (!found) throw new Error(`No button "${label}"`);
  return found;
}

function abortError(): Error {
  const error = new Error('请求已取消');
  error.name = 'AbortError';
  return error;
}

beforeEach(() => {
  warn = vi.spyOn(console, 'warn');
  vi.mocked(resolvePracticeModel).mockResolvedValue(MODEL);
  vi.mocked(PracticePlanApi.listStories).mockResolvedValue({ stories: [] });
  vi.mocked(PracticeApi.saveExamples).mockImplementation((examples) =>
    Promise.resolve({ saved: examples.length, skipped: 0 }),
  );
});

afterEach(async () => {
  mounted?.unmount();
  mounted = undefined;
  releaseRun(STORY_WRITER_RUN);
  releaseRun(STORY_EXAMPLES_RUN);
  await flushPromises();
  expect(warn).not.toHaveBeenCalled();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe('AI examples: choosing a chapter', () => {
  it('asks for a chapter when the URL names none and comes after the stories', async () => {
    await mountView({});
    expect(section().textContent).toContain('Choose a word book and a chapter.');
    expect(PracticeApi.getChapterWords).not.toHaveBeenCalled();
    expect(panelOrder()).toEqual([
      'story-writer-section',
      'story-list-section',
      'story-examples-section',
    ]);
  });

  it('opens the chapter of the URL first and shows how many words lack an example', async () => {
    serveChapter(50, 45);
    await mountView();
    expect(PracticeApi.getChapterWords).toHaveBeenCalledWith(1, 101);
    expect(PracticeApi.listMissingExamples).toHaveBeenCalledWith(101);
    expect(section().textContent).toContain(
      'Words without an example sentence in IELTS vocabulary · Chapter 1: 45 / 50',
    );
    expect(section().querySelector('.picker-stub__book')?.textContent).toBe('1');
    expect(
      JSON.parse(section().querySelector('.picker-stub__chapters')?.textContent ?? ''),
    ).toEqual([CHAPTER]);
    expect(panelOrder()[0]).toBe('story-examples-section');
  });

  it('loads the chapter picked in the picker', async () => {
    serveChapter(30, 0, { id: 201, position: 4 });
    await mountView({});
    section().querySelector<HTMLButtonElement>('.picker-stub__pick-book')?.click();
    await flushPromises();
    expect(section().textContent).toContain('Choose a word book and a chapter.');
    section().querySelector<HTMLButtonElement>('.picker-stub__pick-chapter')?.click();
    await flushPromises();
    expect(PracticeApi.getChapterWords).toHaveBeenCalledWith(2, 201);
    expect(section().textContent).toContain(
      'Every word in IELTS vocabulary · Chapter 4 already has an example sentence.',
    );
    expect(section().textContent).not.toContain('Write example sentences');
  });

  it('puts the picked chapter into the URL, so a reload opens it again', async () => {
    serveChapter(50, 45);
    const { router } = await mountView();
    expect(router.currentRoute.value.fullPath).toBe('/practice/stories?examples=1:101');
    section().querySelector<HTMLButtonElement>('.picker-stub__pick-book')?.click();
    await flushPromises();
    // A book without a chapter is no chapter yet: the URL forgets the old one.
    expect(router.currentRoute.value.query.examples).toBeUndefined();
    section().querySelector<HTMLButtonElement>('.picker-stub__pick-chapter')?.click();
    await flushPromises();
    expect(router.currentRoute.value.query.examples).toBe('2:201');
    expect(router.currentRoute.value.path).toBe('/practice/stories');
  });

  it('cannot write examples without a model', async () => {
    vi.mocked(resolvePracticeModel).mockResolvedValue(undefined);
    serveChapter(50, 45);
    await mountView();
    expect(button('Write example sentences').disabled).toBe(true);
  });
});

describe('AI examples: writing them', () => {
  it('writes the missing words in batches of 20 and saves each batch as AI examples', async () => {
    serveChapter(50, 45);
    vi.mocked(generatePracticeExamples).mockImplementation((requests) =>
      Promise.resolve(examplesFor(requests)),
    );
    await mountView();
    button('Write example sentences').click();
    await flushPromises();

    const requests = vi.mocked(generatePracticeExamples).mock.calls.map((call) => call[0]);
    expect(requests.map((batch) => batch.length)).toEqual([20, 20, 5]);
    expect(requests[0]?.[0]).toEqual({ word: 'word1', meaning: 'n. word1 的释义' });
    expect(requests[2]?.map((item) => item.word)).toEqual([
      'word41',
      'word42',
      'word43',
      'word44',
      'word45',
    ]);
    expect(vi.mocked(generatePracticeExamples).mock.calls[0]?.[1]).toEqual(MODEL);
    expect(PracticeApi.saveExamples).toHaveBeenCalledTimes(3);
    expect(vi.mocked(PracticeApi.saveExamples).mock.calls[0]?.[0][0]).toEqual({
      wordKey: 'word1',
      en: 'The word1 is here.',
      zh: 'word1 在这里。',
      source: 'ai',
      match: 'word1',
    });
    expect(section().textContent).toContain(
      'Example sentences saved: 45. Words without a usable sentence: 0.',
    );
    // The count of missing examples is read again.
    expect(PracticeApi.listMissingExamples).toHaveBeenCalledTimes(2);
  });

  it('shows the batch progress and stops after the batch in progress when cancelled', async () => {
    serveChapter(50, 45);
    vi.mocked(generatePracticeExamples)
      .mockImplementationOnce((requests) => Promise.resolve(examplesFor(requests)))
      .mockImplementationOnce(
        (_requests, _model: AIModel, options?: PracticeAiOptions) =>
          new Promise((_resolve, reject) => {
            options?.signal?.addEventListener('abort', () => reject(abortError()));
          }),
      );
    await mountView();
    button('Write example sentences').click();
    await flushPromises();
    expect(section().querySelector('.ai-task-progress')?.textContent).toContain(
      'Batch 2 of 3 · 20 / 45 words',
    );
    expect(section().querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe(
      '44',
    );
    button('Cancel').click();
    await flushPromises();
    expect(generatePracticeExamples).toHaveBeenCalledTimes(2);
    expect(PracticeApi.saveExamples).toHaveBeenCalledTimes(1);
    expect(section().querySelector('.ai-task-progress')).toBeNull();
    expect(section().textContent).toContain('Stopped. Example sentences saved before that: 20.');
    expect(section().querySelector('[role="alert"]')).toBeNull();
  });

  it('counts words the model gave nothing for and words the server skipped', async () => {
    serveChapter(10, 10);
    vi.mocked(generatePracticeExamples).mockImplementation((requests) =>
      Promise.resolve(examplesFor(requests.slice(0, 7))),
    );
    vi.mocked(PracticeApi.saveExamples).mockResolvedValue({ saved: 6, skipped: 1 });
    await mountView();
    button('Write example sentences').click();
    await flushPromises();
    expect(vi.mocked(PracticeApi.saveExamples).mock.calls[0]?.[0]).toHaveLength(7);
    expect(section().textContent).toContain(
      'Example sentences saved: 6. Words without a usable sentence: 4.',
    );
  });

  it('stops at an AI error and says why', async () => {
    serveChapter(50, 45);
    vi.mocked(generatePracticeExamples)
      .mockImplementationOnce((requests) => Promise.resolve(examplesFor(requests)))
      .mockRejectedValueOnce(Object.assign(new Error('401 Incorrect API key'), { status: 401 }));
    await mountView();
    button('Write example sentences').click();
    await flushPromises();
    expect(generatePracticeExamples).toHaveBeenCalledTimes(2);
    const alert = section().querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Writing example sentences stopped because of an error.');
    expect(alert?.textContent).toContain('Check the API key');
    expect(section().textContent).toContain('Example sentences saved before the error: 20.');
  });
});
