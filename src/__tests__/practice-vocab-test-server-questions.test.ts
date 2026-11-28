import { describe, expect, it } from 'vitest';
import {
  buildVocabTestQuestions,
  splitSample,
  vocabMeaning,
  type StoredVocabQuestion,
  type VocabTestCandidate,
  type VocabTestSampleRow,
} from '../../server/practice/vocab-test/vocab-test-questions';
import {
  parseStoredQuestions,
  publicQuestions,
} from '../../server/practice/vocab-test/vocab-test-records';

/** mulberry32: a small seeded PRNG so that shuffles can be replayed. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random source that replays the given values in order (then repeats them). */
function scripted(values: number[]): () => number {
  let index = 0;
  return () => values[index++ % values.length] ?? 0;
}

function candidate(headword: string, meaning: string, band = 1): VocabTestCandidate {
  return { entryId: headword.length * 1000 + band, headword, band, meaning };
}

function candidates(prefix: string, count: number, band = 1): VocabTestCandidate[] {
  return Array.from({ length: count }, (_, index) =>
    candidate(`${prefix}${index}`, `${prefix}义${index + 1}`, band),
  );
}

function meaningOf(words: readonly VocabTestCandidate[], question: StoredVocabQuestion): string {
  return words.find((word) => word.headword === question.headword)?.meaning ?? '';
}

describe('vocabMeaning', () => {
  it.each([
    ['vt. 放弃, 抛弃, 遗弃, 使屈从\nn. 放任, 无拘束', '放弃, 抛弃'],
    ['vt.vi. 跑, 奔跑\nn. 跑步', '跑, 奔跑'],
    ['art. 那', '那'],
    ['[计] 工作簿', '工作簿'],
    ['[计]\nn. 书, 书籍', '书, 书籍'],
    ['(使)自动化', '(使)自动化'],
  ])('%j → %j (first sense, no part of speech, no domain tag)', (definition, meaning) => {
    expect(vocabMeaning(definition)).toBe(meaning);
  });

  it.each([
    ['n. 汉堡包（等于hamburger）'],
    ['n. 兄弟（brother）'],
    ['工商管理学硕士（Master of Business Administration）'],
    [''],
    ['  \n  '],
  ])('gives no meaning for %j (Latin text would reveal the word)', (definition) => {
    expect(vocabMeaning(definition)).toBe('');
  });

  it('keeps an option within 24 characters', () => {
    const meaning = vocabMeaning(`n. ${'很长的释义'.repeat(10)}`);
    expect(Array.from(meaning).length).toBeLessThanOrEqual(24);
    expect(meaning.endsWith('…')).toBe(true);
  });
});

describe('splitSample', () => {
  function row(id: number, band: number, definition: string): VocabTestSampleRow {
    return { id: String(id), headword: `w${id}`, definition_zh: definition, band };
  }

  it('asks the first three usable words of each band and pools the rest', () => {
    const rows = [
      row(11, 1, 'n. 一'),
      row(12, 1, 'n. 汉堡包（等于hamburger）'),
      row(13, 1, 'n. 二'),
      row(14, 1, 'n. 三'),
      row(15, 1, 'n. 四'),
      row(21, 2, 'n. 五'),
      row(22, 2, ''),
      row(23, 2, 'n. 六'),
    ];
    const { words, pool } = splitSample(rows);
    expect(words.map((word) => word.entryId)).toEqual([11, 13, 14, 21, 23]);
    expect(pool.map((word) => word.entryId)).toEqual([15]);
    expect(words[0]).toEqual({ entryId: 11, headword: 'w11', band: 1, meaning: '一' });
  });
});

describe('buildVocabTestQuestions', () => {
  const words = candidates('q', 6);
  const pool = candidates('d', 30, 2);

  it('gives every question four distinct options with exactly one right answer', () => {
    const questions = buildVocabTestQuestions(words, pool, seeded(7));
    expect(questions).toHaveLength(6);
    for (const question of questions) {
      const right = meaningOf(words, question);
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.options[question.answer]).toBe(right);
      expect(question.options.filter((option) => option === right)).toHaveLength(1);
      expect(question.options.filter((option) => words.some((w) => w.meaning === option))).toEqual([
        right,
      ]);
    }
  });

  it('numbers the questions from 1 in the order they are asked', () => {
    const questions = buildVocabTestQuestions(words, pool, seeded(7));
    expect(questions.map((question) => question.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(questions.map((question) => question.headword)).size).toBe(6);
  });

  it('is deterministic under the injected random source', () => {
    const first = buildVocabTestQuestions(words, pool, seeded(42));
    expect(buildVocabTestQuestions(words, pool, seeded(42))).toEqual(first);
    expect(buildVocabTestQuestions(words, pool, seeded(43))).not.toEqual(first);
  });

  it('orders questions, distractors and options by the random keys it draws', () => {
    // Keys: pool d0..d2 = 0.3, 0.1, 0.2 → distractor order d1, d2, d0; the word = 0.5;
    // options [q0, d1, d2, d0] = 0.9, 0.1, 0.5, 0.3 → d1, d0, d2, q0.
    const random = scripted([0.3, 0.1, 0.2, 0.5, 0.9, 0.1, 0.5, 0.3]);
    const [question] = buildVocabTestQuestions(
      [candidate('q0', '问')],
      candidates('d', 3, 2),
      random,
    );
    expect(question).toEqual({
      id: 1,
      entryId: 2001,
      headword: 'q0',
      band: 1,
      options: ['d义2', 'd义1', 'd义3', '问'],
      answer: 3,
    });
  });

  it('never offers the same headword, the same text or the same first meaning as a distractor', () => {
    const word = candidate('big', '大的, 巨大的');
    const tricky = [
      candidate('big', '另一个义项'),
      candidate('large', '大的, 巨大的'),
      candidate('great', '大的, 重要的'),
      candidate('cat', '猫'),
      candidate('dog', '狗'),
      candidate('cow', '牛'),
    ];
    for (let seed = 1; seed <= 20; seed += 1) {
      const [question] = buildVocabTestQuestions([word], tricky, seeded(seed));
      expect([...(question?.options ?? [])].sort()).toEqual(
        ['大的, 巨大的', '牛', '狗', '猫'].sort(),
      );
    }
  });

  it('uses each pool word once while unused ones remain', () => {
    const questions = buildVocabTestQuestions(
      candidates('q', 5),
      candidates('d', 15, 2),
      seeded(3),
    );
    const distractors = questions.flatMap((question) =>
      question.options.filter((_, index) => index !== question.answer),
    );
    expect(distractors).toHaveLength(15);
    expect(new Set(distractors).size).toBe(15);
  });

  it('reuses distractors only when the pool runs out', () => {
    const questions = buildVocabTestQuestions(candidates('q', 4), candidates('d', 3, 2), seeded(5));
    expect(questions).toHaveLength(4);
    for (const question of questions) {
      expect(question.options.filter((_, index) => index !== question.answer).sort()).toEqual([
        'd义1',
        'd义2',
        'd义3',
      ]);
    }
  });

  it('drops words that cannot get three distractors', () => {
    expect(buildVocabTestQuestions(words, candidates('d', 2, 2), seeded(1))).toEqual([]);
    expect(buildVocabTestQuestions([], pool, seeded(1))).toEqual([]);
  });
});

describe('stored questions', () => {
  const questions = buildVocabTestQuestions(candidates('q', 3), candidates('d', 12, 2), seeded(9));

  it('sends only id, headword and options to the client', () => {
    const sent = publicQuestions(questions);
    expect(sent).toHaveLength(3);
    for (const [index, question] of sent.entries()) {
      expect(Object.keys(question).sort()).toEqual(['headword', 'id', 'options']);
      expect(question.options).toEqual(questions[index]?.options);
    }
    sent[0]?.options.reverse();
    expect(sent[0]?.options).not.toEqual(questions[0]?.options);
  });

  it('reads back what was stored and drops malformed entries', () => {
    const stored: unknown = JSON.parse(JSON.stringify(questions));
    expect(parseStoredQuestions(stored)).toEqual(questions);
    const broken = [
      ...questions,
      { ...questions[0], answer: 4 },
      { ...questions[0], answer: -1 },
      { ...questions[0], options: [1, 2, 3, 4] },
      { ...questions[0], id: '1' },
      { ...questions[0], headword: undefined },
      null,
      'question',
    ];
    expect(parseStoredQuestions(broken)).toEqual(questions);
    expect(parseStoredQuestions({ questions })).toEqual([]);
    expect(parseStoredQuestions(null)).toEqual([]);
  });
});
