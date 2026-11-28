import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { nextTick } from 'vue';
import type { ConfirmationOptions } from 'primevue/confirmationoptions';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';
import PracticeStoriesView from 'src/pages/practice-page/views/PracticeStoriesView.vue';
import {
  STORY_EXAMPLES_RUN,
  STORY_WRITER_RUN,
} from 'src/pages/practice-page/stories/useStoriesRuns';
import type { PracticeStory } from 'src/models/practice-plan';
import { resolvePracticeModel } from 'src/services/ai/tasks/practice-ai-task';
import type { AIModel } from 'src/services/ai/types/ai-model';
import { ApiError } from 'src/services/api-client';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { releaseRun } from 'src/services/practice/shared/active-runs';

const { confirmRequire } = vi.hoisted(() => ({ confirmRequire: vi.fn() }));

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
vi.mock('src/services/ai/tasks/practice-ai-task', () => ({ resolvePracticeModel: vi.fn() }));
vi.mock('src/services/ai/tasks/practice-story-service', () => ({ generatePracticeStory: vi.fn() }));
vi.mock('src/services/ai/tasks/practice-example-service', () => ({
  generatePracticeExamples: vi.fn(),
}));
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: confirmRequire, close: vi.fn() }),
}));
vi.mock('src/components/practice/PracticeChapterPicker.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return { default: defineComponent({ name: 'ChapterPickerStub', render: () => h('div') }) };
});

function makeStory(overrides: Partial<PracticeStory> = {}): PracticeStory {
  return {
    id: 1,
    title: 'The Harbor',
    words: ['harbor', 'lantern'],
    sentences: [
      { en: 'The harbor was quiet that night.', zh: '那天夜里港口很安静。' },
      { en: 'Two lanterns swung above the water.', zh: '两盏灯笼在水面上方摇晃。' },
    ],
    modelName: 'Test Model',
    materialId: 31,
    createdAt: '2026-11-27T08:00:00.000Z',
    ...overrides,
  };
}

let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

async function mountView(locale?: string): Promise<MountedPractice> {
  mounted = mountPractice(PracticeStoriesView, {
    route: { path: '/practice/stories' },
    ...(locale ? { locale } : {}),
  });
  await flushPromises();
  return mounted;
}

const list = (): HTMLElement => {
  const found = mounted?.host.querySelector<HTMLElement>('.story-list-section');
  if (!found) throw new Error('No story list');
  return found;
};

const items = (): HTMLElement[] => [...list().querySelectorAll<HTMLElement>('.story-item')];

function button(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find((item) =>
    item.textContent?.includes(label),
  );
  if (!found) throw new Error(`No button "${label}"`);
  return found;
}

/** Answers the delete confirmation like a click on "Delete". */
function acceptConfirmation(): void {
  const options = confirmRequire.mock.calls.at(-1)?.[0] as ConfirmationOptions | undefined;
  options?.accept?.();
}

beforeEach(() => {
  warn = vi.spyOn(console, 'warn');
  vi.mocked(resolvePracticeModel).mockResolvedValue({ name: 'Test Model' } as AIModel);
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

describe('my stories: states', () => {
  it('shows the loading state, then the empty state', async () => {
    let answer: (value: { stories: PracticeStory[] }) => void = () => undefined;
    vi.mocked(PracticePlanApi.listStories).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    mounted = mountPractice(PracticeStoriesView, { route: { path: '/practice/stories' } });
    await nextTick();
    expect(list().querySelector('.practice-async-state--loading')).not.toBeNull();
    answer({ stories: [] });
    await flushPromises();
    expect(list().querySelector('.practice-async-state--empty')?.textContent).toContain(
      'No saved stories yet.',
    );
  });

  it('shows a failed request as an error with a retry, never as empty', async () => {
    vi.mocked(PracticePlanApi.listStories)
      .mockRejectedValueOnce(new ApiError('', 0, 'network'))
      .mockResolvedValueOnce({ stories: [makeStory()] });
    await mountView();
    const error = list().querySelector('.practice-async-state--error');
    expect(error?.textContent).toContain('Cannot reach the server.');
    expect(list().querySelector('.practice-async-state--empty')).toBeNull();
    button(list(), 'Retry').click();
    await flushPromises();
    expect(PracticePlanApi.listStories).toHaveBeenCalledTimes(2);
    expect(items()).toHaveLength(1);
  });

  it('lists title, words, date, sentence count and model', async () => {
    vi.mocked(PracticePlanApi.listStories).mockResolvedValue({
      stories: [makeStory(), makeStory({ id: 2, title: 'Second', modelName: '' })],
    });
    await mountView('zh-CN');
    const [first, second] = items();
    expect(first?.querySelector('.story-item__title')?.textContent).toBe('The Harbor');
    expect(
      [...(first?.querySelectorAll('.story-item__word') ?? [])].map((word) =>
        word.textContent?.trim(),
      ),
    ).toEqual(['harbor', 'lantern']);
    const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' }).format(
      new Date('2026-11-27T08:00:00.000Z'),
    );
    expect(first?.querySelector('.story-item__meta')?.textContent).toBe(
      `${date} · 2 句 · Test Model`,
    );
    expect(second?.querySelector('.story-item__meta')?.textContent).toBe(`${date} · 2 句`);
  });
});

describe('my stories: actions', () => {
  it('opens the text with the words marked and the translation on demand', async () => {
    vi.mocked(PracticePlanApi.listStories).mockResolvedValue({ stories: [makeStory()] });
    await mountView();
    const [item] = items();
    if (!item) throw new Error('No story');
    const read = button(item, 'Read');
    expect(read.getAttribute('aria-expanded')).toBe('false');
    read.click();
    await nextTick();
    expect(read.getAttribute('aria-expanded')).toBe('true');
    expect([...item.querySelectorAll('.story-text__mark')].map((mark) => mark.textContent)).toEqual(
      ['harbor', 'lanterns'],
    );
    button(item, 'Show Chinese').click();
    await nextTick();
    expect(item.textContent).toContain('那天夜里港口很安静。');
    button(item, 'Hide text').click();
    await nextTick();
    expect(item.querySelector('.story-text')).toBeNull();
  });

  it('opens the listening material for listening and for dictation', async () => {
    vi.mocked(PracticePlanApi.listStories).mockResolvedValue({ stories: [makeStory()] });
    const { push } = await mountView();
    const [item] = items();
    if (!item) throw new Error('No story');
    button(item, 'Intensive listening').click();
    expect(push).toHaveBeenLastCalledWith('/practice/session/listening?material=31&mode=marking');
    button(item, 'Sentence dictation').click();
    expect(push).toHaveBeenLastCalledWith('/practice/session/listening?material=31&mode=dictation');
  });

  it('recreates a deleted listening material', async () => {
    const orphan = makeStory();
    delete orphan.materialId;
    vi.mocked(PracticePlanApi.listStories).mockResolvedValue({ stories: [orphan] });
    vi.mocked(PracticePlanApi.rebuildStoryMaterial).mockResolvedValue({
      story: makeStory({ materialId: 44 }),
    });
    const { push } = await mountView();
    const [item] = items();
    if (!item) throw new Error('No story');
    expect(item.textContent).toContain('Its listening material was deleted.');
    expect(item.textContent).not.toContain('Intensive listening');
    button(item, 'Recreate listening material').click();
    await flushPromises();
    expect(PracticePlanApi.rebuildStoryMaterial).toHaveBeenCalledWith(1);
    const [updated] = items();
    if (!updated) throw new Error('No story');
    expect(updated.textContent).not.toContain('Its listening material was deleted.');
    button(updated, 'Intensive listening').click();
    expect(push).toHaveBeenLastCalledWith('/practice/session/listening?material=44&mode=marking');
  });

  it('shows a failed recreation inline', async () => {
    const orphan = makeStory();
    delete orphan.materialId;
    vi.mocked(PracticePlanApi.listStories).mockResolvedValue({ stories: [orphan] });
    vi.mocked(PracticePlanApi.rebuildStoryMaterial).mockRejectedValue(
      new ApiError('', 404, 'story_not_found'),
    );
    await mountView();
    const [item] = items();
    if (!item) throw new Error('No story');
    button(item, 'Recreate listening material').click();
    await flushPromises();
    const alert = item.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('The listening material could not be recreated.');
    expect(alert?.textContent).toContain('This story could not be found.');
  });

  it('deletes a story after the confirmation', async () => {
    vi.mocked(PracticePlanApi.listStories).mockResolvedValue({
      stories: [makeStory(), makeStory({ id: 2, title: 'Second' })],
    });
    vi.mocked(PracticePlanApi.deleteStory).mockResolvedValue(undefined);
    await mountView();
    const [item] = items();
    if (!item) throw new Error('No story');
    button(item, 'Delete').click();
    expect(confirmRequire).toHaveBeenCalledWith(
      expect.objectContaining({
        group: 'practice',
        header: 'Delete story',
        message: expect.stringContaining('The Harbor') as string,
      }),
    );
    expect(PracticePlanApi.deleteStory).not.toHaveBeenCalled();
    acceptConfirmation();
    await flushPromises();
    expect(PracticePlanApi.deleteStory).toHaveBeenCalledWith(1);
    expect(items().map((entry) => entry.querySelector('.story-item__title')?.textContent)).toEqual([
      'Second',
    ]);
  });

  it('keeps the story and explains a failed deletion', async () => {
    vi.mocked(PracticePlanApi.listStories).mockResolvedValue({ stories: [makeStory()] });
    vi.mocked(PracticePlanApi.deleteStory).mockRejectedValue(
      new ApiError('', 500, 'internal_error'),
    );
    await mountView();
    const [item] = items();
    if (!item) throw new Error('No story');
    button(item, 'Delete').click();
    acceptConfirmation();
    await flushPromises();
    expect(items()).toHaveLength(1);
    expect(item.querySelector('[role="alert"]')?.textContent).toContain(
      'The story could not be deleted.',
    );
  });
});
