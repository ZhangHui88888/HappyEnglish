import type { WordSessionMode, WordStepMode } from 'src/models/practice';

/** Selectable word-session modes, in the order the mode switcher shows them. */
export const WORD_SESSION_MODES: readonly WordSessionMode[] = [
  'smart',
  'dictation',
  'recall',
  'listen_choice',
  'read_choice',
  'walkman',
];

export const WORD_STEP_MODES: readonly WordStepMode[] = [
  'dictation',
  'recall',
  'listen_choice',
  'read_choice',
];

/** Steps every word goes through in a mode, in order (smart: per round of ten words). */
export const MODE_STEPS: Record<WordSessionMode, readonly WordStepMode[]> = {
  smart: ['listen_choice', 'dictation'],
  dictation: ['dictation'],
  recall: ['recall'],
  listen_choice: ['listen_choice'],
  read_choice: ['read_choice'],
  walkman: [],
};

/** Exam tags that have a built-in word book, in list order. */
export const BUILTIN_BOOK_TAGS: readonly string[] = [
  'ielts',
  'toefl',
  'gre',
  'cet6',
  'cet4',
  'ky',
  'gk',
  'zk',
];

export type PracticeView =
  | 'books'
  | 'mistakes'
  | 'favorites'
  | 'mastery'
  | 'listening'
  | 'typing'
  | 'drills'
  | 'stats'
  | 'plan'
  | 'vocab-test'
  | 'stories';

/** Views of `/practice/:view`, in the order of the route pattern. */
export const PRACTICE_VIEWS: readonly PracticeView[] = [
  'books',
  'mistakes',
  'favorites',
  'mastery',
  'listening',
  'typing',
  'drills',
  'stats',
  'plan',
  'vocab-test',
  'stories',
];

export const WORDS_PER_CHAPTER_PRESETS: readonly number[] = [15, 30, 50, 100, 200];

/**
 * Inclusive numeric range. `step` is the increment suggested for UI controls; it is not a
 * validation rule (values between two steps are valid).
 */
export interface PracticeRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/**
 * Numeric limits of SPEC / API.md shared by validation and UI. Ranges are inclusive; a plain
 * number is a maximum (a count, or a length in characters).
 */
export const PRACTICE_LIMITS = {
  /** `answer.playRate` and `listening.playRate`. */
  playRate: { min: 0.5, max: 1.5, step: 0.05 },
  /** `listening.slowRate`. */
  slowRate: { min: 0.5, max: 0.9, step: 0.05 },
  /** `answer.playCount`; only whole numbers are valid. */
  playCount: { min: 1, max: 5, step: 1 },
  /** `answer.continuousGapSeconds`, in seconds. */
  continuousGapSeconds: { min: 3, max: 30, step: 1 },
  /** `walkman.gapSeconds`, in seconds. */
  walkmanGapSeconds: { min: 1, max: 10, step: 1 },
  /** `sound.volume`. */
  volume: { min: 0, max: 1, step: 0.05 },
  /** `review.dailyLimit`; only whole numbers are valid. */
  reviewDailyLimit: { min: 10, max: 500, step: 10 },
  /** Allowed values of `display.fontScale`. */
  fontScales: [1, 1.15, 1.3],

  wordsPerChapter: { min: 5, max: 500, step: 5 },
  bookTitleLength: 80,
  /** Characters of a word book description. */
  bookDescriptionLength: 500,
  bookEntries: 5000,
  /** Word keys in one session start or bulk mastery request. */
  selectionWordKeys: 500,
  /** Review session size (`StartWordSessionInput.limit`). */
  reviewSessionSize: { min: 1, max: 200, step: 1 },
  /** Random sample size of the mistake book (`ErrorWordQuery.sample`). */
  errorSample: 100,
  pageSize: { min: 1, max: 200, step: 1 },
  /** Attempts in one `POST /sessions/:id/attempts`. */
  attemptBatch: 50,
  /** Characters of a typed answer the server keeps. */
  answerLength: 200,
  /** Milliseconds one recorded answer may take (longer values are clamped). */
  responseMs: 3_600_000,
  /** Milliseconds one `PATCH /sessions/:id` may add to the active time. */
  activeMsPerPatch: 120_000,
  /** Milliseconds a run stored with one `POST /activity-sessions` may last (4 h). */
  activityActiveMs: 14_400_000,
  /** Rows one `GET /sessions` returns at most. */
  sessionListLimit: 100,
  /** Word keys in one `GET /words/states`. */
  stateKeys: 200,
  /** Entry ids in one `POST /words/mastered-entry-ids/import`. */
  masteredImportIds: 20_000,
  /** Word keys in one `POST /examples/harvest`. */
  harvestWordKeys: 40,
  /** Items in one `PUT /examples`. */
  exampleBatch: 100,
  exampleLength: 300,
  /** Characters of a text sent to the speech endpoint. */
  speechTextLength: 300,
  /** Characters of a pasted listening material. */
  materialTextLength: 20_000,
  /** Characters of a listening material title (create / rename). */
  materialTitleLength: 200,
  /** Characters of one typed sentence-dictation answer. */
  dictationInputLength: 1000,
  planTitleLength: 60,
  planNoteLength: 300,
  /** Days in one `GET /plan/tasks` range. */
  planRangeDays: 100,
  /** Chapter positions one plan task may reference. */
  planChapterPositions: 500,
  /** Chapters per day accepted by the plan generator. */
  planChaptersPerDay: { min: 1, max: 20, step: 1 },
  statsDays: { min: 7, max: 90, step: 1 },
  /** Words an AI story is generated from. */
  storyPromptWords: { min: 5, max: 20, step: 1 },
  /** Words stored with a story (`StoryInput.words`). */
  storyWords: { min: 1, max: 30, step: 1 },
  storySentences: { min: 1, max: 40, step: 1 },
  /** Each side of a story sentence; below the speech limit so every sentence can be played. */
  storySentenceLength: 250,
  /** Characters of one target word of a story (the longest word a custom word book accepts). */
  storyWordLength: 64,
  /** Characters of a story title. */
  storyTitleLength: 80,
  /** Characters of the model name stored with a story. */
  storyModelNameLength: 120,
  /** Words in one AI example-sentence request. */
  aiExampleWords: 20,
} as const satisfies Record<string, PracticeRange | number | readonly number[]>;
