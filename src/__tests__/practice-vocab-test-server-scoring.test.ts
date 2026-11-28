import { describe, expect, it } from 'vitest';
import type { VocabTestAnswer, VocabTestBand } from 'src/models/practice-plan';
import type { StoredVocabQuestion } from '../../server/practice/vocab-test/vocab-test-questions';
import {
  estimateVocabularySize,
  scoreVocabTest,
} from '../../server/practice/vocab-test/vocab-test-scoring';

function question(id: number, band: number, answer = 0): StoredVocabQuestion {
  const options = [0, 1, 2, 3].map((index) => `${id}号释义${index}`);
  return { id, entryId: 100 + id, headword: `word${id}`, band, options, answer };
}

function band(number: number, asked: number, correct: number): VocabTestBand {
  return { band: number, asked, correct };
}

// Six questions in random band order: bands 2, 1, 2, 1, 1, 2.
const questions = [
  question(1, 2, 0),
  question(2, 1, 1),
  question(3, 2, 2),
  question(4, 1, 3),
  question(5, 1, 0),
  question(6, 2, 1),
];

function right(id: number): VocabTestAnswer {
  return { questionId: id, optionIndex: questions.find((q) => q.id === id)?.answer ?? 0 };
}

describe('estimateVocabularySize', () => {
  it.each([
    [[], 0],
    [[band(1, 3, 3)], 1000],
    [[band(1, 3, 1)], 300],
    [[band(1, 3, 2)], 700],
    [[band(1, 3, 3), band(2, 3, 2)], 1700],
    [[band(1, 3, 2), band(2, 3, 2), band(3, 3, 2)], 2000],
    [[band(1, 4, 1), band(2, 2, 1)], 800],
    [[band(1, 4, 1)], 300],
    [[band(1, 0, 0), band(2, 3, 3)], 1000],
  ])('%j → %i (Σ correct / asked × 1000, nearest 100)', (bands, size) => {
    expect(estimateVocabularySize(bands)).toBe(size);
  });

  it('reaches 20 000 when every band is answered right', () => {
    const bands = Array.from({ length: 20 }, (_, index) => band(index + 1, 3, 3));
    expect(estimateVocabularySize(bands)).toBe(20_000);
  });
});

describe('scoreVocabTest', () => {
  it('counts right answers per band, sorted by band', () => {
    const score = scoreVocabTest(
      questions,
      questions.map((q) => right(q.id)),
    );
    expect(score.correctCount).toBe(6);
    expect(score.bands).toEqual([band(1, 3, 3), band(2, 3, 3)]);
    expect(score.estimatedSize).toBe(2000);
    expect(score.missed).toEqual([]);
  });

  it('counts "I don\'t know", wrong options and unanswered questions as wrong', () => {
    const answers: VocabTestAnswer[] = [
      right(1),
      { questionId: 2, optionIndex: null },
      { questionId: 3, optionIndex: 0 },
      right(4),
    ];
    const score = scoreVocabTest(questions, answers);
    expect(score.correctCount).toBe(2);
    expect(score.bands).toEqual([band(1, 3, 1), band(2, 3, 1)]);
    expect(score.estimatedSize).toBe(700);
    expect(score.missed).toEqual([
      { headword: 'word2', meaning: '2号释义1' },
      { headword: 'word3', meaning: '3号释义2' },
      { headword: 'word5', meaning: '5号释义0' },
      { headword: 'word6', meaning: '6号释义1' },
    ]);
  });

  it('ignores answers to question ids that are not in the test', () => {
    const answers: VocabTestAnswer[] = [
      { questionId: 99, optionIndex: 0 },
      { questionId: 0, optionIndex: 1 },
      { questionId: -3, optionIndex: null },
      right(5),
    ];
    const score = scoreVocabTest(questions, answers);
    expect(score.correctCount).toBe(1);
    expect(score.bands).toEqual([band(1, 3, 1), band(2, 3, 0)]);
    expect(score.missed).toHaveLength(5);
  });

  it('takes the first answer when a question is answered twice', () => {
    const answers: VocabTestAnswer[] = [
      { questionId: 1, optionIndex: 3 },
      right(1),
      right(2),
      { questionId: 2, optionIndex: null },
    ];
    const score = scoreVocabTest(questions, answers);
    expect(score.correctCount).toBe(1);
    expect(score.missed.map((item) => item.headword)).not.toContain('word2');
    expect(score.missed.map((item) => item.headword)).toContain('word1');
  });

  it('scores an empty answer list as all wrong', () => {
    const score = scoreVocabTest(questions, []);
    expect(score.correctCount).toBe(0);
    expect(score.estimatedSize).toBe(0);
    expect(score.missed).toHaveLength(6);
  });

  it('gives no bands for a test without questions', () => {
    expect(scoreVocabTest([], [right(1)])).toEqual({
      correctCount: 0,
      bands: [],
      estimatedSize: 0,
      missed: [],
    });
  });
});
