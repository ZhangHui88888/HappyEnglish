import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AIServiceFactory } from 'src/services/ai/ai-service-factory';
import { generatePracticeStory } from 'src/services/ai/tasks/practice-story-service';
import type { AIModel } from 'src/services/ai/types/ai-model';
import type {
  AIService,
  AIServiceConfig,
  TextGenerationRequest,
  TextGenerationResult,
  TextGenerationStreamCallback,
} from 'src/services/ai/types/ai-service';
import type { AIProcessingTask } from 'src/stores/ai-processing';
import { isCancelledError } from 'src/utils/is-cancelled-error';

const generateText =
  vi.fn<
    (
      config: AIServiceConfig,
      request: TextGenerationRequest,
      onChunk?: TextGenerationStreamCallback,
    ) => Promise<TextGenerationResult>
  >();

const model: AIModel = {
  id: 'model-1',
  name: 'Story Model',
  provider: 'openai',
  model: 'test-model',
  temperature: 0.5,
  maxInputTokens: 0,
  maxOutputTokens: 0,
  apiKey: 'test-key',
  baseUrl: 'https://example.test/v1',
  isDefault: {
    translation: { enabled: true, temperature: 0.3 },
    proofreading: { enabled: false, temperature: 0.7 },
    termsTranslation: { enabled: false, temperature: 0.7 },
    assistant: { enabled: true, temperature: 0.9 },
  },
  enabled: true,
  lastEdited: new Date('2026-01-01T00:00:00Z'),
};

const words = ['harbor', 'lantern', 'whisper', 'journey', 'promise'];

const harborSentence = {
  en: 'Every evening Mia walked down to the old harbor with her grandfather.',
  zh: '每天傍晚，米娅都和祖父一起走到老港口。',
};
const lanternSentence = {
  en: 'He always carried a small lantern because the path was dark.',
  zh: '他总是提着一盏小灯笼，因为小路很黑。',
};
const journeySentence = {
  en: 'On the pier he whispered stories about his first journey at sea.',
  zh: '在码头上，他低声讲述自己第一次出海的旅程。',
};
const promiseSentence = {
  en: 'Mia promised that one day she would sail to those places too.',
  zh: '米娅许诺有一天她也会航行到那些地方。',
};
const fillerSentence = {
  en: 'The boats rocked gently while the gulls called above the quiet water.',
  zh: '小船轻轻摇晃，海鸥在平静的水面上鸣叫。',
};
const fillers = Array.from({ length: 8 }, () => fillerSentence);
/** 47 + 8 × 12 = 143 English words, every target word used (whispered, promised). */
const fullSentences = [
  harborSentence,
  lanternSentence,
  journeySentence,
  promiseSentence,
  ...fillers,
];
/** Same length without the lantern sentence. */
const sentencesWithoutLantern = [
  harborSentence,
  fillerSentence,
  journeySentence,
  promiseSentence,
  ...fillers,
];

function storyReply(sentences = fullSentences, title = 'The Old Harbor'): string {
  return JSON.stringify({ title, sentences });
}

function makeStore() {
  const activeTasks: AIProcessingTask[] = [];
  return {
    activeTasks,
    addTask: vi.fn((task: Omit<AIProcessingTask, 'id' | 'startTime'>) => {
      const id = `task-${activeTasks.length + 1}`;
      activeTasks.push({ ...task, id, startTime: 0, abortController: new AbortController() });
      return Promise.resolve(id);
    }),
    updateTask: vi.fn((id: string, updates: Partial<AIProcessingTask>) => {
      const task = activeTasks.find((item) => item.id === id);
      if (task) Object.assign(task, updates);
      return Promise.resolve();
    }),
    appendThinkingMessage: vi.fn(() => Promise.resolve()),
    appendOutputContent: vi.fn(() => Promise.resolve()),
    removeTask: vi.fn(() => Promise.resolve()),
  };
}

function requestMessages(call: number) {
  return generateText.mock.calls[call]?.[1].messages ?? [];
}

function lastUserPrompt(call: number): string {
  return String(requestMessages(call).at(-1)?.content);
}

beforeEach(() => {
  generateText.mockReset();
  generateText.mockResolvedValue({ text: storyReply() });
  vi.spyOn(AIServiceFactory, 'getService').mockImplementation(
    () => ({ generateText }) as unknown as AIService,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('generatePracticeStory', () => {
  it('runs one "other" task, streams the reply into it and returns the story', async () => {
    const store = makeStore();
    const reply = storyReply();
    generateText.mockImplementation(async (_config, _request, onChunk) => {
      await onChunk?.({ text: reply, done: false });
      return { text: reply };
    });

    const story = await generatePracticeStory(words, model, { aiProcessingStore: store });

    expect(story).toEqual({ title: 'The Old Harbor', sentences: fullSentences });
    expect(generateText).toHaveBeenCalledTimes(1);
    expect(store.addTask).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'other', modelName: 'Story Model', status: 'thinking' }),
    );
    expect(store.updateTask).toHaveBeenCalledWith(
      'task-1',
      expect.objectContaining({ status: 'processing' }),
    );
    expect(store.appendOutputContent).toHaveBeenCalledWith('task-1', reply);
    expect(store.activeTasks[0]?.status).toBe('end');
  });

  it('sends the model settings and an English JSON-only prompt with the target words', async () => {
    await generatePracticeStory(words, model, { aiProcessingStore: makeStore() });

    const config = generateText.mock.calls[0]?.[0];
    expect(config).toMatchObject({
      apiKey: 'test-key',
      baseUrl: 'https://example.test/v1',
      model: 'test-model',
      temperature: 0.9,
    });
    expect(config?.signal).toBeInstanceOf(AbortSignal);
    const [system, user] = requestMessages(0);
    expect(system?.role).toBe('system');
    expect(system?.content).toContain('CEFR level B1–B2');
    expect(user?.content).toContain('Simplified Chinese');
    expect(user?.content).toContain('JSON only');
    expect(user?.content).toContain('140–200 English words');
    expect(user?.content).toContain(`Target words: ${JSON.stringify(words)}`);
  });

  it.each([
    ['a fenced reply', '```json\n' + storyReply() + '\n```'],
    ['a chatty reply', 'Sure! Here is your story:\n' + storyReply() + '\nI hope you like it.'],
    ['a reply with a trailing comma', storyReply().replace(/\]\}$/, '],}')],
  ])('reads the JSON of %s', async (_, text) => {
    generateText.mockResolvedValue({ text });

    const story = await generatePracticeStory(words, model, { aiProcessingStore: makeStore() });

    expect(story.title).toBe('The Old Harbor');
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it('asks again with the conversation so far when the reply has no JSON', async () => {
    generateText
      .mockResolvedValueOnce({ text: 'Sorry, here is a story without JSON.' })
      .mockResolvedValueOnce({ text: storyReply() });

    const story = await generatePracticeStory(words, model, { aiProcessingStore: makeStore() });

    expect(story.sentences).toEqual(fullSentences);
    expect(generateText).toHaveBeenCalledTimes(2);
    const retry = requestMessages(1);
    expect(retry.map((message) => message.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(retry[2]?.content).toBe('Sorry, here is a story without JSON.');
    expect(retry[3]?.content).toContain('could not be used: the reply contains no JSON object');
  });

  it.each([
    ['too short', storyReply(fullSentences.slice(0, 4)), 'the story has 47 English words'],
    [
      'missing a translation',
      storyReply([{ en: harborSentence.en, zh: '' }, ...fullSentences.slice(1)]),
      'sentence 1 needs a non-empty "en" and "zh"',
    ],
    [
      'missing English letters',
      storyReply([{ en: '……', zh: harborSentence.zh }, ...fullSentences.slice(1)]),
      'sentence 1 has no English letter or digit in "en"',
    ],
    ['untitled', storyReply(fullSentences, ' '), '"title" must be a text of 1–80 characters'],
    ['without sentences', JSON.stringify({ title: 'T', sentences: [] }), '"sentences" must be'],
  ])('asks for a correction when the story is %s', async (_, invalid, reason) => {
    generateText.mockResolvedValueOnce({ text: invalid });

    await generatePracticeStory(words, model, { aiProcessingStore: makeStore() });

    expect(generateText).toHaveBeenCalledTimes(2);
    expect(lastUserPrompt(1)).toContain(reason);
  });

  it('fails after three corrections and leaves the task as error', async () => {
    const store = makeStore();
    generateText.mockResolvedValue({ text: 'not json' });

    await expect(generatePracticeStory(words, model, { aiProcessingStore: store })).rejects.toThrow(
      '已达到最大重试次数',
    );

    expect(generateText).toHaveBeenCalledTimes(4);
    expect(store.activeTasks[0]).toMatchObject({ status: 'error' });
    expect(store.activeTasks[0]?.message).toContain('AI 响应格式错误');
  });

  it('names the missing words in one follow-up request and returns the rewrite', async () => {
    generateText
      .mockResolvedValueOnce({ text: storyReply(sentencesWithoutLantern, 'First') })
      .mockResolvedValueOnce({ text: storyReply(fullSentences, 'Rewrite') });

    const story = await generatePracticeStory(words, model, { aiProcessingStore: makeStore() });

    expect(story.title).toBe('Rewrite');
    expect(generateText).toHaveBeenCalledTimes(2);
    const followUp = lastUserPrompt(1);
    expect(followUp).toContain('does not use these target words: lantern.');
    expect(followUp).not.toContain('harbor');
  });

  it('accepts the rewrite even when words are still missing (no second follow-up)', async () => {
    generateText
      .mockResolvedValueOnce({ text: storyReply(sentencesWithoutLantern, 'First') })
      .mockResolvedValueOnce({ text: storyReply(sentencesWithoutLantern, 'Second') });

    const story = await generatePracticeStory(words, model, { aiProcessingStore: makeStore() });

    expect(story.title).toBe('Second');
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it('keeps the first story when the rewrite never becomes valid', async () => {
    const store = makeStore();
    generateText
      .mockResolvedValueOnce({ text: storyReply(sentencesWithoutLantern, 'First') })
      .mockResolvedValue({ text: 'still no JSON' });

    const story = await generatePracticeStory(words, model, { aiProcessingStore: store });

    expect(story.title).toBe('First');
    expect(generateText).toHaveBeenCalledTimes(5);
    expect(store.activeTasks[0]?.status).toBe('end');
  });

  it('counts repeated words once and sends them trimmed', async () => {
    await generatePracticeStory([' harbor ', 'Harbor', ...words.slice(1)], model, {
      aiProcessingStore: makeStore(),
    });

    expect(lastUserPrompt(0)).toContain(`Target words: ${JSON.stringify(words)}`);
  });

  it.each([
    ['four words', words.slice(0, 4)],
    ['five words of which two repeat', ['harbor', 'HARBOR', 'lantern', 'whisper', 'journey']],
    ['21 words', Array.from({ length: 21 }, (_, index) => `word${index}`)],
  ])('rejects %s before creating a task', async (_, list) => {
    const store = makeStore();

    await expect(generatePracticeStory(list, model, { aiProcessingStore: store })).rejects.toThrow(
      '生成故事需要 5–20 个不同的单词',
    );

    expect(store.addTask).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
  });

  it('rejects a disabled model before creating a task', async () => {
    const store = makeStore();

    await expect(
      generatePracticeStory(words, { ...model, enabled: false }, { aiProcessingStore: store }),
    ).rejects.toThrow('所选模型未启用');

    expect(store.addTask).not.toHaveBeenCalled();
  });
});

describe('generatePracticeStory cancellation', () => {
  it('does not call the model when the signal is already aborted', async () => {
    const store = makeStore();
    const controller = new AbortController();
    controller.abort();

    const error: unknown = await generatePracticeStory(words, model, {
      signal: controller.signal,
      aiProcessingStore: store,
    }).catch((reason: unknown) => reason);

    expect(isCancelledError(error)).toBe(true);
    expect(generateText).not.toHaveBeenCalled();
    expect(store.activeTasks[0]).toMatchObject({ status: 'cancelled' });
  });

  it('stops while the reply is streaming', async () => {
    const store = makeStore();
    const controller = new AbortController();
    generateText.mockImplementation(async (_config, _request, onChunk) => {
      controller.abort();
      await onChunk?.({ text: '{"title":', done: false });
      return { text: storyReply() };
    });

    const error: unknown = await generatePracticeStory(words, model, {
      signal: controller.signal,
      aiProcessingStore: store,
    }).catch((reason: unknown) => reason);

    expect(isCancelledError(error)).toBe(true);
    expect(store.activeTasks[0]).toMatchObject({ status: 'cancelled' });
    expect(store.appendOutputContent).not.toHaveBeenCalled();
  });

  it('treats a reply that arrives after the abort as cancelled', async () => {
    const store = makeStore();
    const controller = new AbortController();
    generateText.mockImplementation(() => {
      controller.abort();
      return Promise.resolve({ text: storyReply() });
    });

    const error: unknown = await generatePracticeStory(words, model, {
      signal: controller.signal,
      aiProcessingStore: store,
    }).catch((reason: unknown) => reason);

    expect(isCancelledError(error)).toBe(true);
    expect(store.activeTasks[0]).toMatchObject({ status: 'cancelled' });
  });

  it('keeps a task stopped in the AI panel as cancelled without updating it again', async () => {
    const store = makeStore();
    generateText.mockImplementation(() => {
      // What stopTask does: abort the task's controller and write the cancelled state itself.
      const task = store.activeTasks[0];
      task?.abortController?.abort();
      if (task) Object.assign(task, { status: 'cancelled', message: '已取消' });
      return Promise.resolve({ text: storyReply() });
    });

    const error: unknown = await generatePracticeStory(words, model, {
      aiProcessingStore: store,
    }).catch((reason: unknown) => reason);

    expect(isCancelledError(error)).toBe(true);
    expect(store.activeTasks[0]?.status).toBe('cancelled');
    expect(store.updateTask).not.toHaveBeenCalledWith(
      'task-1',
      expect.objectContaining({ status: 'cancelled' }),
    );
  });

  it('records a provider failure as an error task', async () => {
    const store = makeStore();
    generateText.mockRejectedValue(new Error('401 Unauthorized'));

    await expect(generatePracticeStory(words, model, { aiProcessingStore: store })).rejects.toThrow(
      '401 Unauthorized',
    );

    expect(store.activeTasks[0]).toMatchObject({ status: 'error', message: '401 Unauthorized' });
  });
});
