import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AIServiceFactory } from 'src/services/ai/ai-service-factory';
import { generatePracticeExamples } from 'src/services/ai/tasks/practice-example-service';
import type { AIModel } from 'src/services/ai/types/ai-model';
import type {
  AIService,
  AIServiceConfig,
  TextGenerationRequest,
  TextGenerationResult,
} from 'src/services/ai/types/ai-service';
import type { AIProcessingTask } from 'src/stores/ai-processing';
import { isCancelledError } from 'src/utils/is-cancelled-error';

const generateText =
  vi.fn<
    (config: AIServiceConfig, request: TextGenerationRequest) => Promise<TextGenerationResult>
  >();

const model: AIModel = {
  id: 'model-2',
  name: 'Example Model',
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
    assistant: { enabled: false, temperature: 0.9 },
  },
  enabled: true,
  lastEdited: new Date('2026-01-01T00:00:00Z'),
};

const abandon = {
  word: 'abandon',
  en: 'They abandoned the old car by the road.',
  zh: '他们把旧车丢弃在路边。',
};
const harbor = {
  word: 'harbor',
  en: 'Harbor lights shone through the fog.',
  zh: '港口的灯光穿透了雾气。',
};
const whisper = {
  word: 'whisper',
  en: 'The children whispered at the back of the class.',
  zh: '孩子们在教室后面窃窃私语。',
};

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

function userPrompt(call: number): string {
  return String(generateText.mock.calls[call]?.[1].messages?.at(-1)?.content);
}

function reply(items: unknown[]): { text: string } {
  return { text: JSON.stringify(items) };
}

beforeEach(() => {
  generateText.mockReset();
  vi.spyOn(AIServiceFactory, 'getService').mockImplementation(
    () => ({ generateText }) as unknown as AIService,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('generatePracticeExamples', () => {
  it('returns one validated example per word, in request order, with its match', async () => {
    const store = makeStore();
    generateText.mockResolvedValue(reply([whisper, harbor, abandon]));

    const examples = await generatePracticeExamples(
      [{ word: 'abandon', meaning: 'v. 放弃' }, { word: 'harbor' }, { word: 'whisper' }],
      model,
      { aiProcessingStore: store },
    );

    expect(examples).toEqual([
      { ...abandon, match: 'abandoned' },
      { ...harbor, match: 'Harbor' },
      { ...whisper, match: 'whispered' },
    ]);
    expect(generateText).toHaveBeenCalledTimes(1);
    expect(generateText.mock.calls[0]?.[0].temperature).toBe(0.3);
    expect(store.addTask).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'other', modelName: 'Example Model' }),
    );
    expect(store.activeTasks[0]?.status).toBe('end');
  });

  it('drops every example that breaks a rule and keeps the valid ones', async () => {
    generateText.mockResolvedValue(
      reply([
        abandon,
        {
          word: 'study',
          // 20 words: over the limit of 18.
          en: 'She studies English every single morning before work and again after dinner with her two younger brothers and their friends.',
          zh: '她每天早上上班前都学英语，晚饭后还和两个弟弟一起学。',
        },
        {
          word: 'give up',
          en: 'Never give in when things get hard.',
          zh: '事情变难时永远不要屈服。',
        },
        { word: 'lantern', en: 'A lantern hung by the door.', zh: '' },
        { word: 'lantern', en: 'A lantern hung by the door.' },
        { word: 'teach', en: 'The teacher smiled at us.', zh: '老师对我们笑了。' },
        { word: 'unknown', en: 'This word was never requested.', zh: '这个词没被请求过。' },
        'a plain string',
        { en: 'No word field at all.', zh: '没有单词字段。' },
        whisper,
      ]),
    );

    const examples = await generatePracticeExamples(
      ['abandon', 'study', 'give up', 'lantern', 'teach', 'whisper'].map((word) => ({ word })),
      model,
      { aiProcessingStore: makeStore() },
    );

    expect(examples.map((example) => example.word)).toEqual(['abandon', 'whisper']);
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it('keeps the first valid example of a word that comes twice', async () => {
    const tooLong = { ...harbor, en: `${'very '.repeat(20)}busy harbor.` };
    const second = { ...harbor, en: 'Our harbor is busy in summer.' };
    generateText.mockResolvedValue(reply([tooLong, second, { ...harbor, en: 'Late harbor.' }]));

    const examples = await generatePracticeExamples([{ word: 'harbor' }], model, {
      aiProcessingStore: makeStore(),
    });

    expect(examples).toEqual([{ ...second, match: 'harbor' }]);
  });

  it('matches the requested word whatever its case and apostrophe style in the reply', async () => {
    generateText.mockResolvedValue(
      reply([{ word: 'O’Clock', en: 'We met at five o’clock.', zh: '我们五点见的面。' }]),
    );

    const examples = await generatePracticeExamples([{ word: "o'clock" }], model, {
      aiProcessingStore: makeStore(),
    });

    expect(examples).toEqual([
      { word: "o'clock", en: 'We met at five o’clock.', zh: '我们五点见的面。', match: 'o’clock' },
    ]);
  });

  it.each([
    ['a fenced reply', '```json\n' + JSON.stringify([harbor]) + '\n```'],
    ['an object wrapping the array', JSON.stringify({ examples: [harbor] })],
    ['a chatty reply', `Here you go:\n${JSON.stringify([harbor])}\nGood luck!`],
  ])('reads the array of %s', async (_, text) => {
    generateText.mockResolvedValue({ text });

    const examples = await generatePracticeExamples([{ word: 'harbor' }], model, {
      aiProcessingStore: makeStore(),
    });

    expect(examples).toHaveLength(1);
  });

  it('asks for a correction only when the reply holds no JSON array', async () => {
    generateText
      .mockResolvedValueOnce({ text: '{"word":"harbor","en":"A harbor.","zh":"港口。"}' })
      .mockResolvedValueOnce(reply([harbor]));

    const examples = await generatePracticeExamples([{ word: 'harbor' }], model, {
      aiProcessingStore: makeStore(),
    });

    expect(examples).toHaveLength(1);
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(userPrompt(1)).toContain('the reply contains no JSON array');
  });

  it('accepts an array without a usable example as an empty result', async () => {
    const store = makeStore();
    generateText.mockResolvedValue(reply([]));

    await expect(
      generatePracticeExamples([{ word: 'harbor' }], model, { aiProcessingStore: store }),
    ).resolves.toEqual([]);

    expect(generateText).toHaveBeenCalledTimes(1);
    expect(store.activeTasks[0]?.status).toBe('end');
  });

  it('fails after three corrections', async () => {
    const store = makeStore();
    generateText.mockResolvedValue({ text: 'no examples today' });

    await expect(
      generatePracticeExamples([{ word: 'harbor' }], model, { aiProcessingStore: store }),
    ).rejects.toThrow('已达到最大重试次数');

    expect(generateText).toHaveBeenCalledTimes(4);
    expect(store.activeTasks[0]?.status).toBe('error');
  });

  it('sends each word once with its trimmed meaning in an English JSON-only prompt', async () => {
    generateText.mockResolvedValue(reply([]));

    await generatePracticeExamples(
      [
        { word: ' abandon ', meaning: '  v. 放弃；\n  抛弃  ' },
        { word: 'Abandon' },
        { word: 'harbor', meaning: '   ' },
        { word: 'lantern', meaning: '灯'.repeat(150) },
      ],
      model,
      { aiProcessingStore: makeStore() },
    );

    const prompt = userPrompt(0);
    expect(prompt).toContain('at most 18 words per sentence');
    expect(prompt).toContain('Simplified Chinese');
    expect(prompt).toContain('JSON only');
    expect(prompt).toContain(
      `Target words: ${JSON.stringify([
        { word: 'abandon', meaning: 'v. 放弃； 抛弃' },
        { word: 'harbor' },
        { word: 'lantern', meaning: '灯'.repeat(100) },
      ])}`,
    );
  });

  it('accepts 20 distinct words after removing repeats', async () => {
    generateText.mockResolvedValue(reply([]));
    const twenty = Array.from({ length: 20 }, (_, index) => ({ word: `word${index}` }));

    await generatePracticeExamples([...twenty, { word: 'WORD0' }, { word: ' word1 ' }], model, {
      aiProcessingStore: makeStore(),
    });

    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['no words', []],
    ['only blank words', [{ word: '  ' }]],
    ['21 words', Array.from({ length: 21 }, (_, index) => ({ word: `word${index}` }))],
  ])('rejects %s before creating a task', async (_, items) => {
    const store = makeStore();

    await expect(
      generatePracticeExamples(items, model, { aiProcessingStore: store }),
    ).rejects.toThrow('生成例句需要 1–20 个不同的单词');

    expect(store.addTask).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
  });

  it('is cancelled by an aborted signal without calling the model', async () => {
    const store = makeStore();
    const controller = new AbortController();
    controller.abort();

    const error: unknown = await generatePracticeExamples([{ word: 'harbor' }], model, {
      signal: controller.signal,
      aiProcessingStore: store,
    }).catch((reason: unknown) => reason);

    expect(isCancelledError(error)).toBe(true);
    expect(generateText).not.toHaveBeenCalled();
    expect(store.activeTasks[0]?.status).toBe('cancelled');
  });
});
