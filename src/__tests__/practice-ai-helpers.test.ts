import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aiModelService } from 'src/services/ai-model-service';
import { AIServiceFactory } from 'src/services/ai/ai-service-factory';
import { extractJson, isJsonObject, jsonText } from 'src/services/ai/tasks/practice-ai-json';
import { resolvePracticeModel, runPracticeJsonTask } from 'src/services/ai/tasks/practice-ai-task';
import {
  countEnglishWords,
  findWordForm,
  uniqueByWordKey,
} from 'src/services/ai/tasks/practice-word-forms';
import type { AIModel } from 'src/services/ai/types/ai-model';
import type {
  AIService,
  AIServiceConfig,
  TextGenerationRequest,
  TextGenerationResult,
} from 'src/services/ai/types/ai-service';
import * as aiProcessing from 'src/stores/ai-processing';
import { useSettingsStore } from 'src/stores/settings';

function makeModel(overrides: Partial<AIModel> = {}): AIModel {
  return {
    id: 'model',
    name: 'Model',
    provider: 'openai',
    model: 'test-model',
    temperature: 0.5,
    maxInputTokens: 0,
    maxOutputTokens: 0,
    apiKey: 'test-key',
    baseUrl: 'https://example.test/v1',
    isDefault: {
      translation: { enabled: false, temperature: 0.3 },
      proofreading: { enabled: false, temperature: 0.7 },
      termsTranslation: { enabled: false, temperature: 0.7 },
      assistant: { enabled: false, temperature: 0.9 },
    },
    enabled: true,
    lastEdited: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

function withDefaults(
  id: string,
  tasks: { assistant?: boolean; translation?: boolean },
  enabled = true,
): AIModel {
  const base = makeModel();
  return makeModel({
    id,
    name: id,
    enabled,
    isDefault: {
      ...base.isDefault,
      assistant: { enabled: tasks.assistant ?? false, temperature: 0.9 },
      translation: { enabled: tasks.translation ?? false, temperature: 0.3 },
    },
  });
}

describe('findWordForm', () => {
  it.each([
    ['She studies hard.', 'study', 'studies'],
    ['He studied all night.', 'study', 'studied'],
    ['They are studying.', 'study', 'studying'],
    ['The bus stopped here.', 'stop', 'stopped'],
    ['Stopping is hard.', 'stop', 'Stopping'],
    ['We are making tea.', 'make', 'making'],
    ['She hoped for rain.', 'hope', 'hoped'],
    ['The plant is dying.', 'die', 'dying'],
    ['We agreed at once.', 'agree', 'agreed'],
    ['Seeing is believing.', 'see', 'Seeing'],
    ['Two sharp knives.', 'knife', 'knives'],
    ['Leaves fall in autumn.', 'leaf', 'Leaves'],
    ['She watches the sea.', 'watch', 'watches'],
    ['Old heroes never die.', 'hero', 'heroes'],
    ['Everyone panicked.', 'panic', 'panicked'],
    ['She played the piano.', 'play', 'played'],
    ['Never give up.', 'give up', 'give up'],
    ['She gives\nup too easily.', 'give up', 'gives\nup'],
    ['They are giving up.', 'give up', 'giving up'],
    ['Two ice creams, please.', 'ice cream', 'ice creams'],
    ['We met at five o’clock.', "o'clock", 'o’clock'],
    ['It is a well-known fact.', 'well-known', 'well-known'],
    ['THE HARBOR IS BUSY.', 'Harbor', 'HARBOR'],
    ['The harbor’s lights.', 'harbor', 'harbor'],
    ['I like C++ a lot.', 'C++', 'C++'],
  ])('finds %j for %j as %j', (text, word, match) => {
    expect(findWordForm(text, word)).toBe(match);
  });

  it.each([
    ['a category of cats', 'cat', 'cats'],
    ['the cat sat', 'cat', 'cat'],
  ])('returns the first whole-word occurrence in %j', (text, word, match) => {
    expect(findWordForm(text, word)).toBe(match);
  });

  it.each([
    ['A long category list.', 'cat'],
    ['He went home early.', 'go'],
    ['The teacher smiled.', 'teach'],
    ['Children love games.', 'child'],
    ['', 'cat'],
    ['A cat.', '   '],
  ])('does not find anything in %j for %j', (text, word) => {
    expect(findWordForm(text, word)).toBeUndefined();
  });
});

describe('countEnglishWords', () => {
  it.each([
    ['It’s a well-known fact — really.', 5],
    ['One, two; three!', 3],
    ['5 cats and 10 dogs', 5],
    ['   ', 0],
  ])('counts %j as %i words', (text, count) => {
    expect(countEnglishWords(text)).toBe(count);
  });
});

describe('uniqueByWordKey', () => {
  it('keeps the first item of every word key and drops blank words', () => {
    const items = ['Harbor', 'harbor', '  ', "o'clock", 'O’CLOCK', 'lantern'];

    expect(uniqueByWordKey(items, (item) => item)).toEqual(['Harbor', "o'clock", 'lantern']);
  });
});

describe('isJsonObject and jsonText', () => {
  it.each([
    [{ a: 1 }, true],
    [[], false],
    [null, false],
    ['text', false],
  ])('isJsonObject(%j) is %s', (value, expected) => {
    expect(isJsonObject(value)).toBe(expected);
  });

  it('reads trimmed strings and answers an empty string for anything else', () => {
    const record = { en: '  Hello.  ', zh: 5, nested: { en: 'x' } };

    expect(jsonText(record, 'en')).toBe('Hello.');
    expect(jsonText(record, 'zh')).toBe('');
    expect(jsonText(record, 'nested')).toBe('');
    expect(jsonText(record, 'missing')).toBe('');
  });
});

describe('extractJson', () => {
  it.each([
    ['a bare object', '{"a":1}', 'object', { a: 1 }],
    ['a fenced object', 'Here:\n```json\n{"a":1}\n```\nThanks', 'object', { a: 1 }],
    ['a fence without a language', '```\n[1,2]\n```', 'array', [1, 2]],
    ['an object between chatter', 'Sure! {"a":{"b":[1]}} Done.', 'object', { a: { b: [1] } }],
    ['the array inside an object', '{"items":[{"a":1}]}', 'array', [{ a: 1 }]],
    ['a trailing comma', '{"a":[1,2,],}', 'object', { a: [1, 2] }],
    ['single quotes', "{'a':'b'}", 'object', { a: 'b' }],
  ] as const)('reads %s', (_, text, kind, expected) => {
    expect(extractJson(text, kind)).toEqual(expected);
  });

  it.each([
    ['no JSON at all', 'I cannot help with that.', 'object'],
    ['an object where an array is expected', '{"a":1}', 'array'],
    ['only a closing brace', 'oops }', 'object'],
  ] as const)('throws for %s', (_, text, kind) => {
    expect(() => extractJson(text, kind)).toThrow(`the reply contains no JSON ${kind}`);
  });
});

describe('runPracticeJsonTask', () => {
  const generateText =
    vi.fn<
      (config: AIServiceConfig, request: TextGenerationRequest) => Promise<TextGenerationResult>
    >();

  function run(model: AIModel) {
    return runPracticeJsonTask(
      {
        model,
        messages: [{ role: 'user', content: 'Give me {"ok":true}' }],
        runningMessage: 'running',
        doneMessage: 'done',
        parse: (text) => extractJson(text, 'object'),
      },
      { aiProcessingStore: makeFakeStore() },
    );
  }

  function makeFakeStore() {
    return {
      activeTasks: [],
      addTask: vi.fn(() => Promise.resolve('task-1')),
      updateTask: vi.fn(() => Promise.resolve()),
      appendThinkingMessage: vi.fn(() => Promise.resolve()),
      appendOutputContent: vi.fn(() => Promise.resolve()),
      removeTask: vi.fn(() => Promise.resolve()),
    };
  }

  beforeEach(() => {
    generateText.mockReset();
    generateText.mockResolvedValue({ text: '{"ok":true}' });
    vi.spyOn(AIServiceFactory, 'getService').mockImplementation(
      () => ({ generateText }) as unknown as AIService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['the assistant temperature when the assistant task is enabled', { assistant: true }, 0.9],
    ['the translation temperature otherwise', { translation: true }, 0.3],
  ])('uses %s', async (_, tasks, temperature) => {
    await run(withDefaults('m', tasks));

    expect(generateText.mock.calls[0]?.[0].temperature).toBe(temperature);
  });

  it('falls back to the model temperature when the task settings are missing', async () => {
    const model = makeModel();
    const legacy = { ...model, isDefault: {} } as unknown as AIModel;

    await run(legacy);

    expect(generateText.mock.calls[0]?.[0].temperature).toBe(0.5);
  });

  it('passes custom headers only when the model has them', async () => {
    await run(makeModel());
    await run(makeModel({ customHeaders: { 'x-team': 'practice' } }));

    expect(generateText.mock.calls[0]?.[0]).not.toHaveProperty('customHeaders');
    expect(generateText.mock.calls[1]?.[0].customHeaders).toEqual({ 'x-team': 'practice' });
  });

  it('registers the task in the app AI panel through its adapter when no store is given', async () => {
    const panel = makeFakeStore();
    vi.spyOn(aiProcessing, 'useAIProcessingStore').mockReturnValue(
      panel as unknown as ReturnType<typeof aiProcessing.useAIProcessingStore>,
    );

    await expect(
      runPracticeJsonTask({
        model: makeModel({ name: 'Panel Model' }),
        messages: [],
        runningMessage: 'running',
        doneMessage: 'done',
        parse: (text) => extractJson(text, 'object'),
      }),
    ).resolves.toEqual({ ok: true });

    expect(panel.addTask).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'other', modelName: 'Panel Model', message: 'running' }),
    );
    expect(panel.updateTask).toHaveBeenCalledWith('task-1', { status: 'end', message: 'done' });
  });
});

describe('resolvePracticeModel', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function stored(models: AIModel[]) {
    return vi.spyOn(aiModelService, 'getAllModels').mockResolvedValue(models);
  }

  it('loads the models and prefers the default assistant model', async () => {
    const getAllModels = stored([
      withDefaults('translator', { translation: true }),
      withDefaults('helper', { assistant: true }),
    ]);

    expect((await resolvePracticeModel())?.id).toBe('helper');
    expect(getAllModels).toHaveBeenCalledTimes(1);
  });

  it('falls back to the default translation model', async () => {
    stored([withDefaults('translator', { translation: true })]);

    expect((await resolvePracticeModel())?.id).toBe('translator');
  });

  it('skips disabled models and answers undefined when nothing fits', async () => {
    stored([
      withDefaults('off', { assistant: true }, false),
      withDefaults('other', { assistant: false }),
    ]);

    expect(await resolvePracticeModel()).toBeUndefined();
  });

  it('honours the assistant model chosen in the settings', async () => {
    stored([withDefaults('first', { assistant: true }), withDefaults('chosen', {})]);
    useSettingsStore().settings.taskDefaultModels = { assistant: 'chosen' };

    expect((await resolvePracticeModel())?.id).toBe('chosen');
  });
});
