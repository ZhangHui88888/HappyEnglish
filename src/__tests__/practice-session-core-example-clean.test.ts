import { describe, expect, it, vi } from 'vitest';
import { queryBestExamples } from '../../server/practice/books/word-payload-queries';
import { cleanExampleSentence } from '../../server/practice/media/example-clean';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../server/database', () => ({ getPool: () => ({ query }), withTransaction: vi.fn() }));

/** Harvested example sentences with broken punctuation (W-18). */
describe('cleanExampleSentence', () => {
  it('removes a quotation mark or bracket without its partner', () => {
    expect(
      cleanExampleSentence(
        '“Having a plan isn’t a problem, as long as she can get things done!',
        'plan',
      ),
    ).toBe('Having a plan isn’t a problem, as long as she can get things done!');
    expect(cleanExampleSentence('The dive timer will reset in thirty seconds.】', 'dive')).toBe(
      'The dive timer will reset in thirty seconds.',
    );
    expect(cleanExampleSentence('He said "wait for me at the station.', 'station')).toBe(
      'He said wait for me at the station.',
    );
    expect(cleanExampleSentence('"Run, now!" she shouted at the boy."', 'boy')).toBe(
      '"Run, now!" she shouted at the boy.',
    );
    expect(cleanExampleSentence('wait for me," he said, "at the station."', 'station')).toBe(
      'wait for me, he said, "at the station."',
    );
  });

  it('keeps marks that come in pairs, and apostrophes', () => {
    const sentence = '“Don’t go,” she said (quietly) to the 【guard】 at the gate.';
    expect(cleanExampleSentence(sentence, 'guard')).toBe(sentence);
  });

  it('closes up contractions split after the apostrophe', () => {
    expect(cleanExampleSentence("I' m here as a guest, and you' re late.", 'guest')).toBe(
      "I'm here as a guest, and you're late.",
    );
    expect(cleanExampleSentence('We don’ t know where the key is.', 'key')).toBe(
      'We don’t know where the key is.',
    );
    expect(cleanExampleSentence("The students' tickets were all sold out.", 'tickets')).toBe(
      "The students' tickets were all sold out.",
    );
  });

  it('collapses spaces and drops a sentence that lost the matched word', () => {
    expect(cleanExampleSentence('  A   spare   key  under the mat. ', 'key')).toBe(
      'A spare key under the mat.',
    );
    expect(cleanExampleSentence("Say I' m sorry to her, please.", "I' m")).toBeUndefined();
    expect(cleanExampleSentence('Nothing to see here at all.', '')).toBeUndefined();
  });
});

describe('queryBestExamples', () => {
  it('tidies stored novel sentences on read and leaves the other sources alone', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          word_key: 'dive',
          sentence_en: 'The dive timer will reset in thirty seconds.】',
          sentence_zh: '',
          match_text: 'dive',
          source: 'novel',
        },
        {
          word_key: 'guard',
          sentence_en: 'The guard said “stop.',
          sentence_zh: '卫兵说“停”。',
          match_text: 'guard',
          source: 'user',
        },
        {
          word_key: 'im',
          sentence_en: "Say I' m sorry to her, please.",
          sentence_zh: '',
          match_text: "I' m",
          source: 'novel',
        },
      ],
    });
    const examples = await queryBestExamples(['dive', 'guard', 'im']);
    expect(Object.fromEntries(examples)).toEqual({
      dive: {
        en: 'The dive timer will reset in thirty seconds.',
        zh: '',
        match: 'dive',
        source: 'novel',
      },
      guard: { en: 'The guard said “stop.', zh: '卫兵说“停”。', match: 'guard', source: 'user' },
    });
  });
});
