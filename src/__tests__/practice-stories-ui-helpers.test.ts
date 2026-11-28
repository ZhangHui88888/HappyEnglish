import { afterEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';
import { makePracticeWord } from './practice-fixtures';
import { ApiError } from 'src/services/api-client';
import type { AIProcessingTask } from 'src/stores/ai-processing';
import { createAiActivity } from 'src/pages/practice-page/stories/ai-activity';
import {
  exampleInputs,
  exampleRequest,
  inBatches,
} from 'src/pages/practice-page/stories/example-batches';
import { failureMessageKey } from 'src/pages/practice-page/stories/stories-failure';
import {
  matchesStoriesQuery,
  parseStoriesQuery,
  storiesQueryOf,
} from 'src/pages/practice-page/stories/stories-query';
import { highlightSegments } from 'src/pages/practice-page/stories/story-highlight';
import { addStoryWords, splitWordInput } from 'src/pages/practice-page/stories/story-words';

const marked = (sentence: string, words: string[]): string[] =>
  highlightSegments(sentence, words)
    .filter((segment) => segment.mark)
    .map((segment) => segment.text);

describe('story words', () => {
  it('splits typed text at commas, semicolons and line breaks, also in Chinese forms', () => {
    expect(splitWordInput(' apple, river；bright\nice   cream，don’t、 ,')).toEqual([
      'apple',
      'river',
      'bright',
      'ice cream',
      "don't",
    ]);
  });

  it('skips duplicates by word key and rejects what is not an English word', () => {
    const change = addStoryWords(
      ['Apple'],
      ['apple', 'river', '苹果', '3d', 'café', 'x'.repeat(65)],
    );
    expect(change.words).toEqual(['Apple', 'river', 'café']);
    expect(change.rejected).toEqual(['苹果', '3d', 'x'.repeat(65)]);
    expect(change.overflow).toBe(0);
  });

  it('stops at the most words a story is written from and counts the rest', () => {
    const current = Array.from({ length: 18 }, (_unused, index) => `word${String(index)}`);
    const change = addStoryWords(current, ['alpha', 'beta', 'gamma', 'delta', 'word1']);
    expect(change.words).toHaveLength(20);
    expect(change.words.slice(-2)).toEqual(['alpha', 'beta']);
    expect(change.overflow).toBe(2);
  });
});

describe('stories query', () => {
  it('reads the words and the example chapter', () => {
    expect(parseStoriesQuery({ words: 'apple, river,,bright', examples: '181:5' })).toEqual({
      words: ['apple', 'river', 'bright'],
      examples: { bookId: 181, chapterId: 5 },
    });
  });

  it('joins repeated word parameters and ignores a malformed chapter', () => {
    expect(parseStoriesQuery({ words: ['apple', 'river'], examples: 'x:5' })).toEqual({
      words: ['apple', 'river'],
    });
    expect(parseStoriesQuery({})).toEqual({ words: [] });
  });

  it('writes the words and the chapter back into a query that reads the same', () => {
    const query = storiesQueryOf(['apple', 'give up'], { bookId: 181, chapterId: 5 });
    expect(query).toEqual({ words: 'apple,give up', examples: '181:5' });
    expect(parseStoriesQuery(query)).toEqual({
      words: ['apple', 'give up'],
      examples: { bookId: 181, chapterId: 5 },
    });
    expect(storiesQueryOf([], undefined)).toEqual({});
    expect(matchesStoriesQuery(query, { examples: '181:5', words: 'apple,give up' })).toBe(true);
    expect(matchesStoriesQuery(query, { words: 'apple' })).toBe(false);
    expect(matchesStoriesQuery({}, {})).toBe(true);
  });
});

describe('highlightSegments', () => {
  it('marks target words and their regular inflections as whole words', () => {
    const sentence = 'She stopped at the art shop to start painting, then Stops again.';
    expect(marked(sentence, ['stop', 'art', 'paint'])).toEqual([
      'stopped',
      'art',
      'painting',
      'Stops',
    ]);
  });

  it('marks phrases and joins overlapping marks', () => {
    expect(marked('He gives up the ice cream.', ['give up', 'ice', 'ice cream'])).toEqual([
      'gives up',
      'ice cream',
    ]);
    expect(marked('A well-known town.', ['well-known'])).toEqual(['well-known']);
  });

  it('gives the sentence back when the segments are joined', () => {
    const sentence = 'Rivers flow; the river is quiet.';
    const segments = highlightSegments(sentence, ['river', 'quiet']);
    expect(segments.map((segment) => segment.text).join('')).toBe(sentence);
    expect(highlightSegments('Nothing here.', ['apple'])).toEqual([
      { text: 'Nothing here.', mark: false },
    ]);
  });
});

describe('failureMessageKey', () => {
  const withStatus = (status: number): Error =>
    Object.assign(new Error('Request failed'), { status });

  it('explains practice API errors by their code', () => {
    expect(failureMessageKey(new ApiError('', 404, 'story_not_found'))).toBe(
      'practice.apiErrors.story_not_found',
    );
    expect(failureMessageKey(new ApiError('', 0, 'network'))).toBe('practice.apiErrors.network');
  });

  it('sorts AI errors into reasons', () => {
    const reasons = [
      withStatus(401),
      withStatus(403),
      withStatus(429),
      withStatus(500),
      new Error('AI 响应格式错误：sentence 1 needs a non-empty "en"。已达到最大重试次数。'),
      new Error('所选模型未启用'),
      new TypeError('Failed to fetch'),
      new Error('Connection error.'),
      new Error('something else'),
      'not an error',
    ].map(failureMessageKey);
    expect(reasons).toEqual([
      'practice.stories.aiErrors.auth',
      'practice.stories.aiErrors.auth',
      'practice.stories.aiErrors.busy',
      'practice.stories.aiErrors.service',
      'practice.stories.aiErrors.format',
      'practice.stories.aiErrors.setup',
      'practice.stories.aiErrors.connection',
      'practice.stories.aiErrors.connection',
      'practice.stories.aiErrors.unknown',
      'practice.stories.aiErrors.unknown',
    ]);
  });
});

describe('example batches', () => {
  it('cuts the words into batches of the given size', () => {
    const batches = inBatches(
      Array.from({ length: 45 }, (_unused, index) => index),
      20,
    );
    expect(batches.map((batch) => batch.length)).toEqual([20, 20, 5]);
    expect(batches[2]).toEqual([40, 41, 42, 43, 44]);
  });

  it('asks for a word with its short meaning, or without one', () => {
    expect(exampleRequest(makePracticeWord({ headword: 'river' }))).toEqual({
      word: 'river',
      meaning: 'n. 河流',
    });
    const bare = makePracticeWord({ headword: 'zest' });
    delete bare.shortDefinition;
    expect(exampleRequest(bare)).toEqual({ word: 'zest' });
  });

  it('turns generated examples into AI examples of the chapter words', () => {
    const word = makePracticeWord({ headword: 'Ice cream', wordKey: 'ice cream' });
    const generated = [
      { word: 'Ice cream', en: 'We ate ice creams.', zh: '我们吃了冰淇淋。', match: 'ice creams' },
    ];
    expect(exampleInputs(generated, [word])).toEqual([
      {
        wordKey: 'ice cream',
        en: 'We ate ice creams.',
        zh: '我们吃了冰淇淋。',
        source: 'ai',
        match: 'ice creams',
      },
    ]);
  });
});

describe('createAiActivity', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function fakeStore() {
    const activeTasks = reactive<AIProcessingTask[]>([]);
    return {
      activeTasks,
      addTask: vi.fn((task: Omit<AIProcessingTask, 'id' | 'startTime'>) => {
        activeTasks.push({ ...task, id: 'task-1', startTime: 0 });
        return Promise.resolve('task-1');
      }),
      updateTask: vi.fn(() => Promise.resolve()),
      appendThinkingMessage: vi.fn(() => Promise.resolve()),
      appendOutputContent: vi.fn(() => Promise.resolve()),
      removeTask: vi.fn(() => Promise.resolve()),
    };
  }

  it('follows the task the AI service creates and counts the seconds', async () => {
    vi.useFakeTimers();
    const store = fakeStore();
    const activity = createAiActivity(store);
    const options = activity.begin();
    expect(activity.running.value).toBe(true);
    expect(activity.phase.value).toBe('waiting');

    await options.aiProcessingStore.addTask({ type: 'other', modelName: 'm', status: 'thinking' });
    expect(options.aiProcessingStore.activeTasks).toHaveLength(1);
    const task = store.activeTasks[0];
    if (!task) throw new Error('task missing');
    task.status = 'processing';
    task.outputContent = 'Once upon';
    expect(activity.phase.value).toBe('receiving');
    expect(activity.receivedCharacters.value).toBe(9);

    vi.advanceTimersByTime(3000);
    expect(activity.elapsedSeconds.value).toBe(3);
    activity.end();
    vi.advanceTimersByTime(3000);
    expect(activity.elapsedSeconds.value).toBe(3);
    expect(activity.running.value).toBe(false);
  });

  it('aborts the signal of the current run and starts the next one fresh', () => {
    const activity = createAiActivity(fakeStore());
    const first = activity.begin();
    activity.cancel();
    expect(first.signal.aborted).toBe(true);
    activity.end();
    const second = activity.begin();
    expect(second.signal.aborted).toBe(false);
    expect(activity.elapsedSeconds.value).toBe(0);
    activity.end();
  });
});
