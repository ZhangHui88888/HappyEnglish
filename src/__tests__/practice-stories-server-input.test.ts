import { describe, expect, it } from 'vitest';
import { HttpError } from '../../server/http-helpers';
import { parseStoryInput } from '../../server/practice/stories/story-input';

function rejection(body: Record<string, unknown>): HttpError {
  try {
    parseStoryInput(body);
  } catch (error) {
    if (error instanceof HttpError) return error;
    throw error;
  }
  throw new Error('parseStoryInput accepted the body');
}

const sentence = { en: 'The harbor was quiet.', zh: '港口很安静。' };

describe('parseStoryInput', () => {
  it('returns exactly the four StoryInput fields', () => {
    expect(
      parseStoryInput({
        title: 'The Harbor',
        words: ['harbor'],
        sentences: [sentence],
        modelName: 'gpt',
        extra: 'ignored',
      }),
    ).toEqual({ title: 'The Harbor', words: ['harbor'], sentences: [sentence], modelName: 'gpt' });
  });

  it('treats words that differ only in case, spacing or apostrophe style as one word', () => {
    const input = parseStoryInput({
      title: 'Time',
      words: ["o'clock", 'O’clock', 'ice  cream', 'Ice cream', 'harbor'],
      sentences: [sentence],
    });

    expect(input.words).toEqual(["o'clock", 'ice  cream', 'harbor']);
  });

  it('keeps sentence order and drops unknown sentence fields', () => {
    const input = parseStoryInput({
      title: 'Order',
      words: ['harbor'],
      sentences: [
        { en: 'First.', zh: '第一。', extra: true },
        { en: 'Second.', zh: null },
      ],
    });

    expect(input.sentences).toEqual([
      { en: 'First.', zh: '第一。' },
      { en: 'Second.', zh: '' },
    ]);
  });

  it.each([
    ['title', { words: ['a'], sentences: [sentence] }],
    ['words', { title: 'T', words: null, sentences: [sentence] }],
    ['sentences', { title: 'T', words: ['a'], sentences: null }],
    ['sentences[1].en', { title: 'T', words: ['a'], sentences: [sentence, { zh: '只有中文' }] }],
    // Unspeakable sentences would become listening sentences without audio (G1 finding).
    ['sentences[1].en', { title: 'T', words: ['a'], sentences: [sentence, { en: '— —' }] }],
    ['sentences[0].en', { title: 'T', words: ['a'], sentences: [{ en: '你好。', zh: '你好' }] }],
  ])('rejects a bad %s with HttpError 400 validation_failed', (field, body) => {
    const error = rejection(body);

    expect(error.status).toBe(400);
    expect(error.code).toBe('validation_failed');
    expect(error.message).toContain(field);
  });
});
