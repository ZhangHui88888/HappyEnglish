import { describe, expect, it } from 'vitest';
import type { Paragraph } from 'src/models/novel';
import {
  buildNarrationSegments,
  dictionaryLookupCandidates,
  splitEnglishSentences,
  tokenizeEnglish,
} from '../../server/text-learning';
import { buildCueTimings } from '../../server/media-job-worker';
import type { TtsTimestamp } from '../../server/tts-client';
import { validateAlignment } from '../../server/learning-service';
import { locateAlignmentCandidates } from 'src/services/ai/tasks/alignment-service';

function paragraph(text = '嗯，我一直对这个问题持怀疑态度。'): Paragraph {
  return {
    id: 'paragraph-1',
    text,
    selectedTranslationId: 'translation-1',
    translations: [
      {
        id: 'translation-1',
        translation: 'I was always skeptical about this question.',
        aiModelId: 'test-model',
      },
    ],
  };
}

describe('learning text preparation', () => {
  it('normalizes punctuation and possessives without fabricating candidates', () => {
    expect(dictionaryLookupCandidates('Skeptical,')).toEqual(['skeptical']);
    expect(dictionaryLookupCandidates("Reader's")).toEqual(["reader's", 'reader']);
    expect(dictionaryLookupCandidates('—')).toEqual([]);
  });

  it('preserves token and sentence offsets', () => {
    const text = "It's difficult. Isn't it?";
    expect(tokenizeEnglish(text).map((token) => text.slice(token.start, token.end))).toEqual([
      "It's",
      'difficult',
      "Isn't",
      'it',
    ]);
    expect(splitEnglishSentences(text).map((sentence) => sentence.text)).toEqual([
      "It's difficult.",
      "Isn't it?",
    ]);
  });

  it('groups natural narration segments while retaining sentence cues', () => {
    const paragraphs = Array.from({ length: 7 }, (_, index) => ({
      ...paragraph(`原文 ${index}`),
      id: `p-${index}`,
      selectedTranslationId: `t-${index}`,
      translations: [
        { id: `t-${index}`, translation: `Sentence number ${index}.`, aiModelId: 'test' },
      ],
    }));
    const segments = buildNarrationSegments(paragraphs);
    expect(segments).toHaveLength(2);
    expect(segments[0]?.sentences).toHaveLength(5);
    expect(segments[1]?.sentences).toHaveLength(2);
  });

  it('aligns sentence cues by TTS words instead of timestamp row positions', () => {
    const sentences = [
      {
        id: 'sentence-1',
        paragraphId: 'paragraph-1',
        translationId: 'translation-1',
        ordinal: 0,
        text: 'what might happen here...',
        targetStart: 0,
        targetEnd: 27,
        segmentStart: 0,
        segmentEnd: 27,
      },
      {
        id: 'sentence-2',
        paragraphId: 'paragraph-2',
        translationId: 'translation-2',
        ordinal: 1,
        text: 'Fantasize, my ass!',
        targetStart: 0,
        targetEnd: 18,
        segmentStart: 28,
        segmentEnd: 46,
      },
    ];
    const timestamps: TtsTimestamp[] = [
      { word: 'what', startTime: 0, endTime: 0.2 },
      { word: 'might', startTime: 0.2, endTime: 0.4 },
      { word: 'happen', startTime: 0.4, endTime: 0.6 },
      { word: 'here', startTime: 0.6, endTime: 0.8 },
      { word: '...', startTime: 0.8, endTime: 0.9 },
      { word: 'Fantasize,', startTime: 0.9, endTime: 1.2 },
      { word: 'my', startTime: 1.2, endTime: 1.35 },
      { word: 'ass!', startTime: 1.35, endTime: 1.6 },
    ];

    const cues = buildCueTimings(sentences, timestamps, 1600);

    expect(cues[0]).toMatchObject({ startMs: 0, endMs: 800 });
    expect(cues[1]).toMatchObject({ startMs: 900, endMs: 1600 });
  });
});

describe('alignment validation', () => {
  it('accepts exact spans and rejects low confidence or invalid ranges', () => {
    const item = paragraph();
    const targetStart = item.translations[0]!.translation.indexOf('skeptical');
    const sourceStart = item.text.indexOf('怀疑');
    const valid = {
      paragraphId: item.id,
      targetStart,
      targetEnd: targetStart + 'skeptical'.length,
      sourceStart,
      sourceEnd: sourceStart + '怀疑'.length,
      confidence: 0.92,
    };
    expect(validateAlignment(item, valid)?.sourceText).toBe('怀疑');
    expect(validateAlignment(item, { ...valid, confidence: 0.74 })).toBeNull();
    expect(validateAlignment(item, { ...valid, targetEnd: 999 })).toBeNull();
  });

  it('locates only exact AI-proposed substrings', () => {
    const item = paragraph();
    expect(
      locateAlignmentCandidates(
        [item],
        [
          {
            paragraphId: item.id,
            targetText: 'skeptical',
            sourceText: '怀疑',
            confidence: 0.9,
          },
          {
            paragraphId: item.id,
            targetText: 'invented word',
            sourceText: '并不存在',
            confidence: 0.99,
          },
        ],
      ),
    ).toHaveLength(1);
  });
});
