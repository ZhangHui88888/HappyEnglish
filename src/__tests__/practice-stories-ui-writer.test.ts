import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';
import { makeLearnerState } from './practice-fixtures';
import PracticeStoriesView from 'src/pages/practice-page/views/PracticeStoriesView.vue';
import {
  STORY_EXAMPLES_RUN,
  STORY_WRITER_RUN,
} from 'src/pages/practice-page/stories/useStoriesRuns';
import type { LearnerWordItem } from 'src/models/practice';
import type { PracticeStory } from 'src/models/practice-plan';
import { resolvePracticeModel } from 'src/services/ai/tasks/practice-ai-task';
import type { PracticeAiOptions } from 'src/services/ai/tasks/practice-ai-task';
import { generatePracticeStory } from 'src/services/ai/tasks/practice-story-service';
import type { AIModel } from 'src/services/ai/types/ai-model';
import { ApiError } from 'src/services/api-client';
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
vi.mock('src/components/practice/PracticeChapterPicker.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return { default: defineComponent({ name: 'ChapterPickerStub', render: () => h('div') }) };
});

const WORDS = ['apple', 'river', 'bright', 'travel', 'quiet'];
const MODEL = { name: `Model ${'x'.repeat(130)}` } as AIModel;
const STORY = {
  title: 'The Quiet River',
  sentences: [
    { en: 'An apple fell into the quiet river.', zh: '一个苹果掉进了安静的河里。' },
    { en: 'We travelled along the bright rivers.', zh: '我们沿着明亮的河流旅行。' },
  ],
};

let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

function mountView(query: Record<string, string> = { words: WORDS.join(',') }): MountedPractice {
  mounted = mountPractice(PracticeStoriesView, { route: { path: '/practice/stories', query } });
  return mounted;
}

const host = (): HTMLElement => {
  if (!mounted) throw new Error('not mounted');
  return mounted.host;
};

function button(label: string, root: ParentNode = host()): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find((item) =>
    item.textContent?.includes(label),
  );
  if (!found) throw new Error(`No button "${label}"`);
  return found;
}

const chips = (): string[] =>
  [...host().querySelectorAll('.story-words__chip span')].map((item) => item.textContent ?? '');

function abortError(): Error {
  const error = new Error('请求已取消');
  error.name = 'AbortError';
  return error;
}

/** A story request that only ends when it is cancelled. */
function pendingUntilAborted(): Promise<never> {
  return new Promise<never>(() => undefined);
}

beforeEach(() => {
  warn = vi.spyOn(console, 'warn');
  vi.mocked(resolvePracticeModel).mockResolvedValue(MODEL);
  vi.mocked(PracticePlanApi.listStories).mockResolvedValue({ stories: [] });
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

describe('stories view: no model', () => {
  it('explains that a model is needed and links to the AI models page', async () => {
    vi.mocked(resolvePracticeModel).mockResolvedValue(undefined);
    const { push } = mountView();
    await flushPromises();
    const notice = host().querySelector('.stories-model-notice');
    expect(notice?.textContent).toContain('No AI model is set up yet');
    const link = notice?.querySelector('a');
    expect(link?.getAttribute('href')).toBe('/ai');
    expect(link?.textContent).toContain('AI models');
    expect(button('Write story').disabled).toBe(true);
    link?.click();
    await flushPromises();
    expect(push).toHaveBeenCalledWith('/ai');
  });

  it('shows a failure to read the models with a retry', async () => {
    vi.mocked(resolvePracticeModel).mockRejectedValueOnce(new Error('IndexedDB is gone'));
    mountView();
    await flushPromises();
    expect(host().querySelector('.practice-async-state--error')).not.toBeNull();
    button('Retry').click();
    await flushPromises();
    expect(resolvePracticeModel).toHaveBeenCalledTimes(2);
    expect(host().querySelector('.practice-async-state--error')).toBeNull();
    expect(host().querySelector('.stories-model-notice')).toBeNull();
  });
});

describe('stories view: words', () => {
  it('starts with the words of the query', async () => {
    mountView();
    await flushPromises();
    expect(chips()).toEqual(WORDS);
    expect(host().textContent).toContain('Words: 5 / 20');
    expect(button('Write story').disabled).toBe(false);
  });

  it('adds typed words with Enter, reports what was refused and removes chips', async () => {
    mountView({ words: 'apple,river' });
    await flushPromises();
    expect(host().textContent).toContain('Add at least 5 words to write a story.');
    expect(button('Write story').disabled).toBe(true);
    const input = host().querySelector<HTMLInputElement>('.story-words__input');
    if (!input) throw new Error('input missing');
    input.value = 'Bright, travel，苹果; quiet';
    input.dispatchEvent(new Event('input'));
    await nextTick();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await flushPromises();
    expect(chips()).toEqual(['apple', 'river', 'Bright', 'travel', 'quiet']);
    expect(host().querySelector('.story-words__notice')?.textContent).toContain('Not added: 苹果');
    expect(input.value).toBe('');
    host().querySelector<HTMLButtonElement>('[aria-label="Remove “river”"]')?.click();
    await nextTick();
    expect(chips()).toEqual(['apple', 'Bright', 'travel', 'quiet']);
  });

  it('keeps the word list in the URL, so Back and a reload bring it back', async () => {
    const { router } = mountView({ words: 'apple,river' });
    await flushPromises();
    const input = host().querySelector<HTMLInputElement>('.story-words__input');
    if (!input) throw new Error('input missing');
    input.value = 'give up';
    input.dispatchEvent(new Event('input'));
    await nextTick();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/practice/stories');
    expect(router.currentRoute.value.query.words).toBe('apple,river,give up');
    host().querySelector<HTMLButtonElement>('[aria-label="Remove “river”"]')?.click();
    await flushPromises();
    expect(router.currentRoute.value.query.words).toBe('apple,give up');

    // Leaving the page releases the runs; coming back to this URL restores the list.
    const back = router.currentRoute.value.fullPath;
    mounted?.unmount();
    releaseRun(STORY_WRITER_RUN);
    releaseRun(STORY_EXAMPLES_RUN);
    const again = mountPractice(PracticeStoriesView, { route: { path: back } });
    mounted = again;
    await flushPromises();
    expect(chips()).toEqual(['apple', 'give up']);
    expect(again.router.currentRoute.value.fullPath).toBe(back);

    host().querySelector<HTMLButtonElement>('[aria-label="Remove “apple”"]')?.click();
    host().querySelector<HTMLButtonElement>('[aria-label="Remove “give up”"]')?.click();
    await flushPromises();
    expect(again.router.currentRoute.value.fullPath).toBe('/practice/stories');
  });

  it('leaves an Enter that confirms an IME composition alone', async () => {
    mountView({ words: '' });
    await flushPromises();
    const input = host().querySelector<HTMLInputElement>('.story-words__input');
    if (!input) throw new Error('input missing');
    input.value = 'apple';
    input.dispatchEvent(new Event('input'));
    await nextTick();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true }));
    await flushPromises();
    expect(chips()).toEqual([]);
    button('Add').click();
    await flushPromises();
    expect(chips()).toEqual(['apple']);
  });

  it('picks words from the mistake book', async () => {
    const item = (headword: string): LearnerWordItem => ({
      wordKey: headword,
      headword,
      definition: `n. ${headword} 的释义`,
      shortDefinition: { pos: 'n.', text: `${headword} 的释义` },
      state: makeLearnerState({ wordKey: headword }),
    });
    vi.mocked(PracticeApi.listErrorWords).mockResolvedValue({
      items: ['apple', 'forest', 'window'].map(item),
      total: 3,
      page: 1,
      pageSize: 200,
    });
    mountView({ words: 'apple' });
    await flushPromises();
    button('From the mistake book').click();
    await flushPromises();
    expect(PracticeApi.listErrorWords).toHaveBeenCalledWith({ pageSize: 200 });
    const rows = [...document.body.querySelectorAll('.story-picker__row')];
    // "apple" is already in the list, so it is not offered again.
    expect(rows.map((row) => row.querySelector('.story-picker__word')?.textContent)).toEqual([
      'forest',
      'window',
    ]);
    for (const row of rows) {
      row.querySelector('input')?.click();
      await nextTick();
    }
    button('Add (2)', document.body).click();
    await flushPromises();
    expect(chips()).toEqual(['apple', 'forest', 'window']);
  });
});

describe('stories view: picking saved words', () => {
  it('reads the saved words and says when there are none', async () => {
    vi.mocked(PracticeApi.listFavorites).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 200,
    });
    mountView();
    await flushPromises();
    button('From saved words').click();
    await flushPromises();
    expect(PracticeApi.listFavorites).toHaveBeenCalledWith({ pageSize: 200 });
    expect(PracticeApi.listErrorWords).not.toHaveBeenCalled();
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Saved words');
    expect(dialog?.textContent).toContain('You have not saved any words yet.');
    expect(button('Add (0)', document.body).disabled).toBe(true);
    // Closing and opening again reads the list again.
    button('Cancel', document.body).click();
    await flushPromises();
    button('From saved words').click();
    await flushPromises();
    expect(PracticeApi.listFavorites).toHaveBeenCalledTimes(2);
  });
});

describe('stories view: writing a story', () => {
  it('writes a story, shows the progress and previews it with the words marked', async () => {
    let finish: (story: typeof STORY) => void = () => undefined;
    vi.mocked(generatePracticeStory).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    mountView();
    await flushPromises();
    button('Write story').click();
    await flushPromises();
    expect(generatePracticeStory).toHaveBeenCalledWith(
      WORDS,
      MODEL,
      expect.objectContaining({ signal: expect.any(AbortSignal) as AbortSignal }),
    );
    expect(host().querySelector('.ai-task-progress')?.textContent).toContain('Writing your story');
    expect(host().textContent).toContain('Waiting for the model…');
    expect(host().querySelector<HTMLInputElement>('.story-words__input')?.disabled).toBe(true);

    finish(STORY);
    await flushPromises();
    expect(host().querySelector('.ai-task-progress')).toBeNull();
    expect(host().querySelector('.story-draft__title')?.textContent).toBe('The Quiet River');
    const marks = [...host().querySelectorAll('.story-draft .story-text__mark')];
    expect(marks.map((mark) => mark.textContent)).toEqual([
      'apple',
      'quiet',
      'river',
      'travelled',
      'bright',
      'rivers',
    ]);
    expect(host().textContent).not.toContain('一个苹果');
    button('Show Chinese').click();
    await nextTick();
    expect(host().textContent).toContain('一个苹果掉进了安静的河里。');
    expect(button('Write a new version').disabled).toBe(false);
  });

  it('cancels a running request without an error', async () => {
    vi.mocked(generatePracticeStory).mockImplementation(
      (_words: string[], _model: AIModel, options?: PracticeAiOptions) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () => reject(abortError()));
        }),
    );
    mountView();
    await flushPromises();
    button('Write story').click();
    await flushPromises();
    button('Cancel').click();
    await flushPromises();
    const options = vi.mocked(generatePracticeStory).mock.calls[0]?.[2];
    expect(options?.signal?.aborted).toBe(true);
    expect(host().querySelector('.ai-task-progress')).toBeNull();
    expect(host().querySelector('[role="alert"]')).toBeNull();
    expect(host().querySelector('.story-draft')).toBeNull();
    expect(button('Write story').disabled).toBe(false);
  });

  it('shows why the story could not be written', async () => {
    vi.mocked(generatePracticeStory).mockRejectedValue(
      new Error('AI 响应格式错误：the story has 47 English words。已达到最大重试次数。'),
    );
    mountView();
    await flushPromises();
    button('Write story').click();
    await flushPromises();
    const alert = host().querySelector('.stories-failure');
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.textContent).toContain('The story could not be written.');
    expect(alert?.textContent).toContain('could not be used, even after several corrections');
    expect(alert?.textContent).not.toContain('47');
  });

  it('keeps a running request and its draft when a layout switch re-creates the view', async () => {
    let finish: (story: typeof STORY) => void = () => undefined;
    vi.mocked(generatePracticeStory).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    // MainLayout re-creates the page on a layout switch; the route stays the same.
    const layout = ref(0);
    const LayoutHost = defineComponent({
      setup: () => () => h(PracticeStoriesView, { key: layout.value }),
    });
    mounted = mountPractice(LayoutHost, {
      route: { path: '/practice/stories', query: { words: WORDS.join(',') } },
    });
    await flushPromises();
    button('Write story').click();
    await flushPromises();
    layout.value += 1;
    await flushPromises();
    expect(host().querySelector('.ai-task-progress')).not.toBeNull();
    finish(STORY);
    await flushPromises();
    expect(host().querySelector('.story-draft__title')?.textContent).toBe('The Quiet River');
    expect(generatePracticeStory).toHaveBeenCalledTimes(1);
    expect(chips()).toEqual(WORDS);
  });

  it('cancels the request when the page is left', async () => {
    vi.mocked(generatePracticeStory).mockImplementation(pendingUntilAborted);
    const { router } = mountView();
    await flushPromises();
    button('Write story').click();
    await flushPromises();
    const options = vi.mocked(generatePracticeStory).mock.calls[0]?.[2];
    await router.push('/practice/mistakes');
    mounted?.unmount();
    expect(options?.signal?.aborted).toBe(true);
  });
});

describe('stories view: saving a story', () => {
  const saved: PracticeStory = {
    id: 7,
    ...STORY,
    words: WORDS,
    modelName: MODEL.name.slice(0, 120),
    materialId: 31,
    createdAt: '2026-11-28T08:00:00.000Z',
  };

  async function writeDraft(): Promise<MountedPractice> {
    vi.mocked(generatePracticeStory).mockResolvedValue(STORY);
    const view = mountView();
    await flushPromises();
    button('Write story').click();
    await flushPromises();
    return view;
  }

  it('saves the draft as a listening material and opens it for listening or dictation', async () => {
    vi.mocked(PracticePlanApi.createStory).mockResolvedValue({ story: saved });
    const { push } = await writeDraft();
    button('Save as listening material').click();
    await flushPromises();
    expect(PracticePlanApi.createStory).toHaveBeenCalledWith({
      ...STORY,
      words: WORDS,
      modelName: MODEL.name.slice(0, 120),
    });
    expect(host().textContent).toContain('Saved to “My stories”.');
    expect(host().querySelector('.stories-list .story-item__title')?.textContent).toBe(
      'The Quiet River',
    );
    button('Intensive listening').click();
    expect(push).toHaveBeenLastCalledWith('/practice/session/listening?material=31&mode=marking');
    button('Sentence dictation').click();
    expect(push).toHaveBeenLastCalledWith('/practice/session/listening?material=31&mode=dictation');
  });

  it('shows a failed save with the reason and keeps the draft', async () => {
    vi.mocked(PracticePlanApi.createStory).mockRejectedValue(
      new ApiError('', 400, 'validation_failed'),
    );
    await writeDraft();
    button('Save as listening material').click();
    await flushPromises();
    const alert = host().querySelector('.stories-failure');
    expect(alert?.textContent).toContain('The story could not be saved.');
    expect(alert?.textContent).toContain('Some of the input is not valid.');
    expect(button('Save as listening material').disabled).toBe(false);
  });
});
