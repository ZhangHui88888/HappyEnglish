import type { DictionaryAccent } from 'src/models/learning';
import type {
  AttemptBatchInput,
  BulkMasteryInput,
  ErrorWordQuery,
  ExampleInput,
  FavoriteInput,
  LearnerWordItem,
  LearnerWordState,
  MasteryInput,
  MasteryLevel,
  MasteryList,
  PagedResult,
  PracticeSession,
  PracticeSessionKind,
  PracticeWord,
  RechapterInput,
  ReviewSummary,
  SessionPatchInput,
  StartActivitySessionInput,
  StartWordSessionInput,
  StatsOverview,
  WordBookDetail,
  WordBookInput,
  WordBookRef,
  WordBookSaveResult,
  WordBookSummary,
  WordChapterRef,
  WordExample,
  WordListQuery,
  WordSessionState,
} from 'src/models/practice';
import { apiRequest, apiUrl, toQuery } from 'src/services/api-client';
import { LearningApi } from 'src/services/learning-api';
import { isSingleSpeechWord } from 'src/shared/practice-words';
import { toLocalDate } from 'src/utils/practice-dates';

const send = (method: 'POST' | 'PUT' | 'PATCH', body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

/** Client of `/api/practice` for word books, sessions, learner words, examples and statistics. */
export const PracticeApi = {
  // Books
  listBooks: (): Promise<{ books: WordBookSummary[] }> => apiRequest('/practice/books'),
  createBook: (input: WordBookInput): Promise<WordBookSaveResult> =>
    apiRequest('/practice/books', send('POST', input)),
  getBook: (bookId: number): Promise<{ book: WordBookDetail }> =>
    apiRequest(`/practice/books/${bookId}`),
  updateBook: (bookId: number, input: WordBookInput): Promise<WordBookSaveResult> =>
    apiRequest(`/practice/books/${bookId}`, send('PUT', input)),
  patchBook: (
    bookId: number,
    patch: { title?: string; description?: string; inLibrary?: boolean },
  ): Promise<{ book: WordBookSummary }> =>
    apiRequest(`/practice/books/${bookId}`, send('PATCH', patch)),
  deleteBook: (bookId: number): Promise<void> =>
    apiRequest(`/practice/books/${bookId}`, { method: 'DELETE' }),
  rechapterBook: (bookId: number, input: RechapterInput): Promise<{ book: WordBookDetail }> =>
    apiRequest(`/practice/books/${bookId}/rechapter`, send('POST', input)),
  getChapterWords: (
    bookId: number,
    chapterId: number,
    options: { withOptions?: boolean } = {},
  ): Promise<{ book: WordBookRef; chapter: WordChapterRef; words: PracticeWord[] }> =>
    apiRequest(
      `/practice/books/${bookId}/chapters/${chapterId}/words${toQuery({ options: options.withOptions ? 1 : undefined })}`,
    ),
  getBookSource: (bookId: number): Promise<{ input: WordBookInput }> =>
    apiRequest(`/practice/books/${bookId}/source`),

  // Sessions
  startSession: (input: StartWordSessionInput): Promise<WordSessionState> =>
    apiRequest('/practice/sessions', send('POST', input)),
  getSession: (sessionId: number): Promise<WordSessionState> =>
    apiRequest(`/practice/sessions/${sessionId}`),
  postAttempts: (
    sessionId: number,
    batch: AttemptBatchInput,
  ): Promise<{ states: LearnerWordState[] }> =>
    apiRequest(`/practice/sessions/${sessionId}/attempts`, send('POST', batch)),
  patchSession: (
    sessionId: number,
    patch: SessionPatchInput,
  ): Promise<{ session: PracticeSession }> =>
    apiRequest(`/practice/sessions/${sessionId}`, send('PATCH', patch)),
  listSessions: (
    query: { kind?: PracticeSessionKind; limit?: number } = {},
  ): Promise<{ sessions: PracticeSession[] }> => apiRequest(`/practice/sessions${toQuery(query)}`),
  startActivitySession: (input: StartActivitySessionInput): Promise<{ session: PracticeSession }> =>
    apiRequest('/practice/activity-sessions', send('POST', input)),

  // Learner words
  listErrorWords: (query: ErrorWordQuery = {}): Promise<PagedResult<LearnerWordItem>> =>
    apiRequest(`/practice/words/errors${toQuery(query)}`),
  removeErrorWords: (wordKeys: string[]): Promise<{ removed: number }> =>
    apiRequest('/practice/words/errors/remove', send('POST', { wordKeys })),
  listFavorites: (query: WordListQuery = {}): Promise<PagedResult<LearnerWordItem>> =>
    apiRequest(`/practice/words/favorites${toQuery(query)}`),
  setFavorite: (input: FavoriteInput): Promise<{ state: LearnerWordState }> =>
    apiRequest('/practice/words/favorite', send('PUT', input)),
  listMastery: (level: MasteryLevel, query: WordListQuery = {}): Promise<MasteryList> =>
    apiRequest(`/practice/words/mastery${toQuery({ level, ...query })}`),
  setMastery: (input: MasteryInput): Promise<{ state: LearnerWordState }> =>
    apiRequest('/practice/words/mastery', send('PUT', input)),
  bulkSetMastery: (input: BulkMasteryInput): Promise<{ updated: number }> =>
    apiRequest('/practice/words/mastery/bulk', send('POST', input)),
  getMasteredEntryIds: (): Promise<{ entryIds: number[] }> =>
    apiRequest('/practice/words/mastered-entry-ids'),
  importMasteredEntryIds: (entryIds: number[]): Promise<{ imported: number }> =>
    apiRequest('/practice/words/mastered-entry-ids/import', send('POST', { entryIds })),
  getWordStates: (wordKeys: string[]): Promise<{ states: LearnerWordState[] }> =>
    apiRequest(`/practice/words/states${toQuery({ keys: wordKeys.join(',') })}`),
  /** `localDate` defaults to today in the browser's time zone. */
  getReviewSummary: (
    query: { localDate?: string; dailyLimit?: number } = {},
  ): Promise<ReviewSummary> =>
    apiRequest(`/practice/review/summary${toQuery({ localDate: toLocalDate(), ...query })}`),
  clearReview: (): Promise<{ cleared: number }> =>
    apiRequest('/practice/review/clear', send('POST', {})),

  // Examples and statistics
  harvestExamples: (wordKeys: string[]): Promise<{ examples: Record<string, WordExample> }> =>
    apiRequest('/practice/examples/harvest', send('POST', { wordKeys })),
  saveExamples: (examples: ExampleInput[]): Promise<{ saved: number; skipped: number }> =>
    apiRequest('/practice/examples', send('PUT', { examples })),
  listMissingExamples: (chapterId: number): Promise<{ wordKeys: string[] }> =>
    apiRequest(`/practice/examples/missing${toQuery({ chapterId })}`),
  /** `localDate` defaults to today in the browser's time zone. */
  getStats: (query: { localDate?: string; days?: number } = {}): Promise<StatsOverview> =>
    apiRequest(`/practice/stats/overview${toQuery({ localDate: toLocalDate(), ...query })}`),
};

/**
 * Audio URL that speaks `text`: the dictionary pronunciation endpoint for a single word (shared
 * with the reader's word clicks), the practice speech endpoint for anything else.
 */
export function practiceSpeechUrl(text: string, accent: DictionaryAccent): string {
  const spoken = text.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  return isSingleSpeechWord(spoken)
    ? LearningApi.dictionaryPronunciationUrl(spoken, accent)
    : apiUrl(`/practice/speech${toQuery({ text: spoken, accent, v: 1 })}`);
}
