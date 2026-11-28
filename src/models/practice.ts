export type WordBookKind = 'builtin' | 'custom';
export type WordOrder = 'frequency' | 'alphabet' | 'shuffle' | 'original';
export type WordSessionMode =
  | 'smart'
  | 'dictation'
  | 'recall'
  | 'listen_choice'
  | 'read_choice'
  | 'walkman';
export type WordStepMode = 'dictation' | 'recall' | 'listen_choice' | 'read_choice';
export type WordSessionKind = 'chapter' | 'review' | 'errors' | 'favorites';
export type ActivitySessionKind = 'listening' | 'typing' | 'drill';
export type PracticeSessionKind = WordSessionKind | ActivitySessionKind;
export type ExampleSource = 'ai' | 'novel' | 'user';
export type MasteryLevel = 'mastered' | 'familiar';
export type WordOutcome = 'correct' | 'wrong';

export interface WordBookRef {
  id: number;
  kind: WordBookKind;
  title: string;
  builtinKey?: string;
}

export interface WordChapterRef {
  id: number;
  position: number;
  title?: string;
}

export interface WordBookProgress {
  learnedWords: number;
  masteredWords: number;
  completedChapters: number;
}

export interface WordBookSummary extends WordBookRef {
  description: string;
  examTag?: string;
  skipTags: string[];
  /** Members left out because of `skipTags`. */
  skippedWords: number;
  wordsPerChapter: number;
  wordOrder: WordOrder;
  wordCount: number;
  chapterCount: number;
  inLibrary: boolean;
  lastStudiedAt?: string;
  lastChapterId?: number;
  progress: WordBookProgress;
}

export interface WordBookChapter extends WordChapterRef {
  wordCount: number;
  learnedWords: number;
  masteredWords: number;
  /** Accuracy (0..1) of the newest completed regular session of this chapter. */
  lastAccuracy?: number;
  lastSessionAt?: string;
  unfinishedSessionId?: number;
  unfinishedMode?: WordSessionMode;
  unfinishedCompleted?: number;
  /** Words in the unfinished session (it may skip mastered words, so it can be below wordCount). */
  unfinishedTotal?: number;
  /** Set when a regular session of the chapter was completed (with or without answered words). */
  completed?: true;
}

export interface WordBookDetail extends WordBookSummary {
  chapters: WordBookChapter[];
}

export interface WordBookChapterInput {
  title?: string;
  text: string;
}

export interface WordBookInput {
  title: string;
  description?: string;
  wordsPerChapter: number;
  chapters: WordBookChapterInput[];
}

export interface WordBookSaveResult {
  book: WordBookDetail;
  duplicates: number;
  /** At most 50 samples each. */
  invalidLines: string[];
  unmatched: string[];
}

export interface RechapterInput {
  wordsPerChapter: number;
  wordOrder: WordOrder;
  /** Built-in books only; omitted = keep the current value. */
  skipTags?: string[];
}

export interface WordSense {
  pos: string;
  text: string;
}

export interface WordExample {
  en: string;
  zh: string;
  /** Exact substring of `en` to blank. */
  match: string;
  source: ExampleSource;
}

export interface WordOption {
  wordKey: string;
  pos: string;
  text: string;
}

export interface LearnerWordState {
  wordKey: string;
  isFavorite: boolean;
  isMastered: boolean;
  inErrorBook: boolean;
  inReview: boolean;
  correctCount: number;
  wrongCount: number;
  streak: number;
  reviewDueDate?: string;
}

export interface PracticeWordSource {
  wordKey: string;
  headword: string;
  entryId?: number;
  customDefinition?: string;
}

export interface PracticeWord {
  wordKey: string;
  headword: string;
  entryId?: number;
  phoneticUk?: string;
  phoneticUs?: string;
  partsOfSpeech: string[];
  /** Full Chinese definition, lines separated by "\n"; empty when unknown. */
  definition: string;
  senses: WordSense[];
  shortDefinition?: WordSense;
  /** "com·mit·tee"; equals the headword when it cannot be split. */
  syllables: string;
  example?: WordExample;
  /** Four shuffled options including the correct one; absent when four cannot be built. */
  options?: WordOption[];
  state: LearnerWordState;
}

export interface PracticeSession {
  id: number;
  kind: PracticeSessionKind;
  mode: string;
  /** Stored data title (book title or the activity's title); prefer book / chapterPosition / material. */
  title: string;
  book?: WordBookRef;
  chapter?: WordChapterRef;
  chapterPosition?: number;
  material?: { id: number; title: string };
  localDate: string;
  startedAt: string;
  endedAt?: string;
  activeMs: number;
  totalItems: number;
  completedItems: number;
  correctItems: number;
  wrongItems: number;
  isCompleted: boolean;
  meta: Record<string, unknown>;
}

export interface AnsweredStep {
  wordKey: string;
  mode: WordStepMode;
  isCorrect: boolean;
  answer?: string;
  wordOutcome?: WordOutcome;
}

export interface WordSessionState {
  session: PracticeSession;
  /** In run order. */
  words: PracticeWord[];
  /** First tries already recorded for this session, oldest first. A word is finished when every step of the mode has one. */
  answered: AnsweredStep[];
  skippedWithoutDefinition: number;
  skippedMastered: number;
  nextChapterId?: number;
}

export interface ErrorWordQuery {
  q?: string;
  bookId?: number;
  chapterId?: number;
  mode?: WordStepMode;
  minWrong?: number;
  from?: string;
  to?: string;
  /** Random sample of this many rows (max 100) instead of a page. */
  sample?: number;
  page?: number;
  pageSize?: number;
}

export interface StartWordSessionInput {
  kind: WordSessionKind;
  mode: WordSessionMode;
  localDate: string;
  bookId?: number;
  chapterId?: number;
  /** chapter: subset run; errors / favorites: explicit selection (max 500). */
  wordKeys?: string[];
  /** errors only, instead of wordKeys. Neither given = newest 200. */
  errorFilter?: ErrorWordQuery;
  /** review: requested size, default 50, max 200. */
  limit?: number;
  /** review: daily cap from preferences, default 100. */
  dailyLimit?: number;
  shuffle?: boolean;
  /** chapter: keep mastered words in the run. */
  includeMastered?: boolean;
}

export interface StartActivitySessionInput {
  kind: ActivitySessionKind;
  mode: string;
  title: string;
  localDate: string;
  materialId?: number;
  totalItems?: number;
  completedItems?: number;
  correctItems?: number;
  wrongItems?: number;
  /** Whole duration of a run stored in one call (max 4 h). */
  activeMs?: number;
  isCompleted?: boolean;
  meta?: Record<string, unknown>;
}

export interface AttemptInput {
  /** crypto.randomUUID() created when the answer is given; makes retries idempotent. */
  clientId: string;
  wordKey: string;
  mode: WordStepMode;
  isCorrect: boolean;
  isFirstTry: boolean;
  /** Set on exactly one attempt per word per session (see SPEC 6.7). */
  wordOutcome?: WordOutcome;
  answer?: string;
  responseMs?: number;
}

export interface AttemptBatchInput {
  localDate: string;
  attempts: AttemptInput[];
}

export interface SessionPatchInput {
  localDate: string;
  activeMsDelta?: number;
  totalItems?: number;
  completedItems?: number;
  correctItems?: number;
  wrongItems?: number;
  isCompleted?: boolean;
  /** Shallow-merged into the stored meta. */
  meta?: Record<string, unknown>;
}

export interface LearnerWordItem {
  wordKey: string;
  headword: string;
  entryId?: number;
  phoneticUk?: string;
  phoneticUs?: string;
  definition: string;
  shortDefinition?: WordSense;
  state: LearnerWordState;
  lastWrongAt?: string;
  lastWrongDate?: string;
  lastWrongInput?: string;
  lastWrongMode?: WordStepMode;
  lastWrongBook?: WordBookRef;
  lastWrongChapter?: WordChapterRef;
  favoritedAt?: string;
  masteredAt?: string;
}

export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface WordListQuery {
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface FavoriteInput {
  /** Give wordKey, or entryId (reader word card), or headword for a word not seen before. */
  wordKey?: string;
  entryId?: number;
  headword?: string;
  favorite: boolean;
  addToReview?: boolean;
  /** Needed with addToReview: the new card is due on this date. */
  localDate?: string;
}

export interface MasteryInput {
  wordKey?: string;
  entryId?: number;
  mastered: boolean;
}

export interface BulkMasteryInput {
  /** Either explicit keys (max 500) or every word of a chapter. */
  wordKeys?: string[];
  chapterId?: number;
  mastered: boolean;
}

export interface MasteryList extends PagedResult<LearnerWordItem> {
  counts: Record<MasteryLevel, number>;
}

export interface ReviewSummary {
  inReview: number;
  dueNow: number;
  reviewedToday: number;
  remainingToday: number;
  /** Earliest due date after today, when nothing is due now. */
  nextDueDate?: string;
}

export interface ExampleInput {
  wordKey: string;
  en: string;
  zh: string;
  source: ExampleSource;
  match?: string;
}

export interface DailyStat {
  date: string;
  words: number;
  newWords: number;
  attempts: number;
  correct: number;
  activeMs: number;
  sessions: number;
}

export interface StatsOverview {
  today: DailyStat;
  totals: { words: number; activeMs: number; sessions: number; activeDays: number };
  streakDays: number;
  /** Ascending, zero-filled, `days` entries ending at `localDate`. */
  daily: DailyStat[];
  byKind: Array<{ kind: PracticeSessionKind; activeMs: number; sessions: number }>;
  counts: {
    errors: number;
    sentenceErrors: number;
    favorites: number;
    mastered: number;
    familiar: number;
    inReview: number;
    dueNow: number;
  };
}
