/**
 * Deterministic practice data for tests. Optional contract fields are either present with a
 * realistic value or absent, never `undefined`; remove one with `delete fixture.field`.
 */
import type {
  LearnerWordState,
  PracticeSession,
  PracticeWord,
  WordBookChapter,
  WordBookDetail,
  WordOption,
  WordSessionState,
} from 'src/models/practice';
import { toWordKey } from 'src/shared/practice-words';

type WordSeed = readonly [headword: string, pos: string, meaning: string];

const SAMPLE_WORDS: readonly WordSeed[] = [
  ['apple', 'n.', '苹果'],
  ['river', 'n.', '河流'],
  ['bright', 'a.', '明亮的'],
  ['travel', 'vi.', '旅行'],
  ['quiet', 'a.', '安静的'],
  ['market', 'n.', '市场'],
  ['borrow', 'vt.', '借入'],
  ['window', 'n.', '窗户'],
  ['gentle', 'a.', '温和的'],
  ['answer', 'n.', '答案'],
  ['forest', 'n.', '森林'],
  ['carry', 'vt.', '携带'],
];
const FIXTURE_DATE = '2026-11-27';
const FIXTURE_TIME = `${FIXTURE_DATE}T08:00:00.000Z`;

/** The seed at `index`; beyond the sample list the words are "word13", "word14", … */
function seedAt(index: number): WordSeed {
  return SAMPLE_WORDS[index] ?? [`word${index + 1}`, 'n.', `释义${index + 1}`];
}

const toOption = ([headword, pos, text]: WordSeed): WordOption => ({
  wordKey: toWordKey(headword),
  pos,
  text,
});

/** The correct option plus the next three seeds, with the correct one at position `index % 4`. */
function optionsFor(correct: WordOption, index: number, poolSize: number): WordOption[] {
  const size = Math.max(poolSize, 4);
  const options = [1, 2, 3].map((offset) => toOption(seedAt((index + offset) % size)));
  options.splice(index % 4, 0, correct);
  return options;
}

function buildWord(
  seed: WordSeed,
  index: number,
  poolSize: number,
  wordKey = toWordKey(seed[0]),
): PracticeWord {
  const [headword, pos, meaning] = seed;
  const middle = Math.ceil(headword.length / 2);
  return {
    wordKey,
    headword,
    entryId: 1001 + index,
    phoneticUk: `/ˈ${headword}/`,
    phoneticUs: `/ˈ${headword}/`,
    partsOfSpeech: [pos.replace('.', '')],
    definition: `${pos} ${meaning}`,
    senses: [{ pos, text: meaning }],
    shortDefinition: { pos, text: meaning },
    syllables: `${headword.slice(0, middle)}·${headword.slice(middle)}`,
    example: {
      en: `The word ${headword} appears in this sentence.`,
      zh: `这个句子里出现了“${meaning}”。`,
      match: headword,
      source: 'novel',
    },
    options: optionsFor({ wordKey, pos, text: meaning }, index, poolSize),
    state: makeLearnerState({ wordKey }),
  };
}

export function makeLearnerState(overrides: Partial<LearnerWordState> = {}): LearnerWordState {
  return {
    wordKey: 'apple',
    isFavorite: false,
    isMastered: false,
    inErrorBook: false,
    inReview: false,
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    ...overrides,
  };
}

/**
 * A dictionary word (default "apple") with phonetics, an example and four options. The word
 * key, the learner state, the example and the correct option all follow `overrides.headword` /
 * `overrides.wordKey`; every other override replaces the generated field as it is.
 */
export function makePracticeWord(overrides: Partial<PracticeWord> = {}): PracticeWord {
  const headword = overrides.headword ?? 'apple';
  const index = SAMPLE_WORDS.findIndex(([sample]) => sample === toWordKey(headword));
  const seed: WordSeed = SAMPLE_WORDS[index] ?? [headword, 'n.', `${headword} 的释义`];
  const base = buildWord(seed, Math.max(index, 0), SAMPLE_WORDS.length, overrides.wordKey);
  return { ...base, ...overrides };
}

/** An unfinished session; a chapter session (the default kind) carries its book and chapter. */
export function makeSession(overrides: Partial<PracticeSession> = {}): PracticeSession {
  const kind = overrides.kind ?? 'chapter';
  const source: Partial<PracticeSession> =
    kind === 'chapter'
      ? {
          book: { id: 1, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' },
          chapter: { id: 101, position: 1 },
          chapterPosition: 1,
        }
      : {};
  return {
    id: 1,
    kind,
    mode: 'dictation',
    title: 'IELTS',
    ...source,
    localDate: FIXTURE_DATE,
    startedAt: FIXTURE_TIME,
    activeMs: 0,
    totalItems: 0,
    completedItems: 0,
    correctItems: 0,
    wrongItems: 0,
    isCompleted: false,
    meta: {},
    ...overrides,
  };
}

/** A fresh chapter session with `wordCount` distinct words (nothing answered yet). */
export function makeWordSessionState(
  wordCount = 3,
  overrides: Partial<WordSessionState> = {},
): WordSessionState {
  return {
    session: makeSession({ totalItems: wordCount }),
    words: Array.from({ length: wordCount }, (_unused, index) =>
      buildWord(seedAt(index), index, wordCount),
    ),
    answered: [],
    skippedWithoutDefinition: 0,
    skippedMastered: 0,
    nextChapterId: 102,
    ...overrides,
  };
}

const makeChapter = (index: number): WordBookChapter => ({
  id: 101 + index,
  position: index + 1,
  wordCount: 50,
  learnedWords: 0,
  masteredWords: 0,
});

/** The built-in IELTS book in the library, with `chapterCount` untouched chapters of 50 words. */
export function makeBookDetail(
  chapterCount = 3,
  overrides: Partial<WordBookDetail> = {},
): WordBookDetail {
  return {
    id: 1,
    kind: 'builtin',
    title: 'IELTS',
    builtinKey: 'ielts',
    description: '',
    examTag: 'ielts',
    skipTags: ['zk', 'gk'],
    skippedWords: 0,
    wordsPerChapter: 50,
    wordOrder: 'frequency',
    wordCount: chapterCount * 50,
    chapterCount,
    inLibrary: true,
    progress: { learnedWords: 0, masteredWords: 0, completedChapters: 0 },
    chapters: Array.from({ length: chapterCount }, (_unused, index) => makeChapter(index)),
    ...overrides,
  };
}
