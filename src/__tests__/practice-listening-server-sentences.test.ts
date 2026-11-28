import { describe, expect, it } from 'vitest';
import type { Paragraph } from 'src/models/novel';
import {
  chapterParagraphUnits,
  contentHash,
  customTextSentences,
  sentencesContentHash,
  totalWords,
  unitSentences,
} from '../../server/practice/listening/material-content';
import {
  hasSpeakableText,
  paragraphSentences,
  splitLongSentence,
} from '../../server/practice/listening/sentence-builder';

const LONG_SENTENCE =
  'Consequently, the global political landscape was divided into three poles: the North Atlantic Treaty Organization military bloc (NATO), led by the United States and its allies; the central Eurasian red regime under the leadership of the Union of Soviet Socialist Republics (CCCP); and the Pan-Asian Cooperation Alliance (PCA), made up of Huaxia and the nations of South Asia.';

function paragraph(id: string, text: string, translation?: string): Paragraph {
  return {
    id,
    text,
    selectedTranslationId: translation === undefined ? '' : `${id}-t`,
    translations:
      translation === undefined ? [] : [{ id: `${id}-t`, translation, aiModelId: 'model' }],
  };
}

describe('paragraphSentences', () => {
  it('keeps ordinary sentences apart', () => {
    expect(paragraphSentences('He swallowed hard. The beauty arched an eyebrow.')).toEqual([
      'He swallowed hard.',
      'The beauty arched an eyebrow.',
    ]);
  });

  it('joins a piece to a previous one that ends with an abbreviation', () => {
    expect(paragraphSentences('Mr. Smith arrived late. He sat down.')).toEqual([
      'Mr. Smith arrived late.',
      'He sat down.',
    ]);
    expect(paragraphSentences('We bought apples, pears, etc. Then we went home.')).toEqual([
      'We bought apples, pears, etc. Then we went home.',
    ]);
  });

  it('joins a piece that starts with a lower-case letter', () => {
    expect(paragraphSentences('“Really?” she asked him twice. Then she left the room.')).toEqual([
      '“Really?” she asked him twice.',
      'Then she left the room.',
    ]);
  });

  it('joins a short first piece to the next one', () => {
    expect(
      paragraphSentences('“Name?” The busty woman swept a hand through her long hair.'),
    ).toEqual(['“Name?” The busty woman swept a hand through her long hair.']);
    expect(paragraphSentences('Yes. I will come tomorrow.')).toEqual([
      'Yes. I will come tomorrow.',
    ]);
  });

  it('joins a short piece to the previous one', () => {
    expect(paragraphSentences('I waited for hours. Nothing. Then the door opened.')).toEqual([
      'I waited for hours. Nothing.',
      'Then the door opened.',
    ]);
  });

  it('keeps a lone short sentence', () => {
    expect(paragraphSentences('Hmm.')).toEqual(['Hmm.']);
  });

  it('drops pieces without letters or digits and paragraphs made only of them', () => {
    expect(paragraphSentences('……')).toEqual([]);
    expect(paragraphSentences('—— ！')).toEqual([]);
    expect(paragraphSentences('')).toEqual([]);
  });

  it('collapses inner whitespace, line breaks included', () => {
    expect(paragraphSentences('He went to the\nstore   yesterday morning.')).toEqual([
      'He went to the store yesterday morning.',
    ]);
  });

  it('splits a sentence that is too long to be spoken', () => {
    const parts = paragraphSentences(LONG_SENTENCE);
    expect(parts).toHaveLength(2);
    expect(parts[0]).toMatch(/its allies;$/);
    expect(parts[1]).toMatch(/^the central Eurasian/);
    expect(parts.join(' ')).toBe(LONG_SENTENCE);
  });
});

describe('splitLongSentence', () => {
  it('leaves a sentence of up to 250 characters alone', () => {
    const sentence = `${'a'.repeat(249)}.`;
    expect(splitLongSentence(sentence)).toEqual([sentence]);
  });

  it('falls back to commas, then spaces', () => {
    const commas = Array.from({ length: 30 }, (_, index) => `clause number ${index}`).join(', ');
    const commaParts = splitLongSentence(commas);
    expect(commaParts.length).toBeGreaterThan(1);
    expect(commaParts.slice(0, -1).every((part) => part.endsWith(','))).toBe(true);
    const words = 'word '.repeat(120).trim();
    const wordParts = splitLongSentence(words);
    expect(wordParts.every((part) => part.length <= 250 && !part.startsWith(' '))).toBe(true);
    expect(wordParts.join(' ')).toBe(words);
  });

  it('cuts text without any break point at the limit', () => {
    expect(splitLongSentence('x'.repeat(600)).map((part) => part.length)).toEqual([250, 250, 100]);
  });
});

describe('hasSpeakableText', () => {
  it('needs an ASCII letter or digit', () => {
    expect(hasSpeakableText('36D…')).toBe(true);
    expect(hasSpeakableText('江晨……')).toBe(false);
    expect(hasSpeakableText('')).toBe(false);
  });
});

describe('chapterParagraphUnits', () => {
  const paragraphs = [
    paragraph('p1', '一滴冷汗滑过江晨的额前。', 'A bead of cold sweat slid down his forehead.'),
    paragraph('p2', '起码有36D……'),
    paragraph('p3', '……', '……'),
    { ...paragraph('p4', '咦？', 'Huh?'), selectedTranslationId: 'missing' },
    paragraph('p5', '憧憬个屁啊！', '  What the hell was there to fantasize about?!  '),
  ];

  it('takes the selected translation as English and the source as the other side', () => {
    expect(chapterParagraphUnits(paragraphs, 'target')).toEqual([
      {
        key: 'p1',
        en: 'A bead of cold sweat slid down his forehead.',
        zh: '一滴冷汗滑过江晨的额前。',
      },
      { key: 'p5', en: '  What the hell was there to fantasize about?!  ', zh: '憧憬个屁啊！' },
    ]);
  });

  it('takes the source as English for a book written in English', () => {
    const english = [
      paragraph('e1', 'Hello there, my friend.', '你好，我的朋友。'),
      paragraph('e2', 'No translation yet.'),
      paragraph('e3', '……', '……'),
    ];
    expect(chapterParagraphUnits(english, 'source')).toEqual([
      { key: 'e1', en: 'Hello there, my friend.', zh: '你好，我的朋友。' },
      { key: 'e2', en: 'No translation yet.', zh: '' },
    ]);
  });

  it('builds sentences that share the paragraph key and the paragraph source', () => {
    const units = chapterParagraphUnits(
      [paragraph('p1', '他咽了口唾沫。她笑了。', 'He swallowed hard. She laughed at him.')],
      'target',
    );
    expect(unitSentences(units)).toEqual([
      { en: 'He swallowed hard.', zh: '他咽了口唾沫。她笑了。', paragraphKey: 'p1' },
      { en: 'She laughed at him.', zh: '他咽了口唾沫。她笑了。', paragraphKey: 'p1' },
    ]);
  });
});

describe('customTextSentences', () => {
  it('splits paragraphs at blank lines and numbers them', () => {
    const text =
      'The first paragraph is here. It has two sentences.\r\n\r\nThe second one\nwraps a line.\n\n   \n\nThird and last one.';
    expect(customTextSentences(text)).toEqual([
      { en: 'The first paragraph is here.', zh: '', paragraphKey: '1' },
      { en: 'It has two sentences.', zh: '', paragraphKey: '1' },
      { en: 'The second one wraps a line.', zh: '', paragraphKey: '2' },
      { en: 'Third and last one.', zh: '', paragraphKey: '3' },
    ]);
  });

  it('returns nothing for text without English', () => {
    expect(customTextSentences('江晨……\n\n——')).toEqual([]);
  });
});

describe('content hash and word count', () => {
  it('is stable and changes with any part of the content', () => {
    const rows = [['p1', 'He swallowed hard.', '他咽了口唾沫。']];
    expect(contentHash(rows)).toBe(contentHash([['p1', 'He swallowed hard.', '他咽了口唾沫。']]));
    expect(contentHash(rows)).toMatch(/^[0-9a-f]{64}$/);
    expect(contentHash([['p2', 'He swallowed hard.', '他咽了口唾沫。']])).not.toBe(
      contentHash(rows),
    );
    expect(contentHash([['p1', 'He swallowed hard.', '']])).not.toBe(contentHash(rows));
  });

  it('hashes sentences with an empty key when they have none', () => {
    const sentences = [{ en: 'Tom ran home.', zh: '汤姆跑回家。' }];
    expect(sentencesContentHash(sentences)).toBe(
      contentHash([['', 'Tom ran home.', '汤姆跑回家。']]),
    );
  });

  it('counts the word and number tokens of all sentences', () => {
    expect(
      totalWords([
        { en: 'At least a 36D…', zh: '' },
        { en: 'Jiang Chen’s face.', zh: '' },
      ]),
    ).toBe(8);
  });
});
