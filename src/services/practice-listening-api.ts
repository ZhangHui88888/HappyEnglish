import type { DictionaryAccent } from 'src/models/learning';
import type { PagedResult, PracticeSession, StartActivitySessionInput } from 'src/models/practice';
import type {
  CandidateBook,
  ChapterCandidate,
  ChapterImportResult,
  ComprehensionRating,
  DictationInput,
  DictationResult,
  ListeningMaterialDetail,
  ListeningMaterialSummary,
  ListeningSentence,
  ListeningSource,
  SentenceErrorItem,
} from 'src/models/practice-listening';
import { apiRequest, apiUrl, toQuery } from 'src/services/api-client';

const send = (method: 'POST' | 'PUT' | 'PATCH', body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

/** Client of `/api/practice/listening`: materials, sentence ratings, dictation and mistakes. */
export const PracticeListeningApi = {
  listMaterials: (source?: ListeningSource): Promise<{ materials: ListeningMaterialSummary[] }> =>
    apiRequest(`/practice/listening/materials${toQuery({ source })}`),
  createMaterial: (input: {
    title: string;
    text: string;
  }): Promise<{ material: ListeningMaterialDetail }> =>
    apiRequest('/practice/listening/materials', send('POST', input)),
  listCandidateBooks: (): Promise<{ books: CandidateBook[] }> =>
    apiRequest('/practice/listening/chapter-candidates'),
  listChapterCandidates: (bookId: string): Promise<{ chapters: ChapterCandidate[] }> =>
    apiRequest(`/practice/listening/chapter-candidates${toQuery({ bookId })}`),
  importChapter: (input: {
    bookId: string;
    chapterId: string;
    replace?: boolean;
  }): Promise<ChapterImportResult> =>
    apiRequest('/practice/listening/materials/from-chapter', send('POST', input)),
  getMaterial: (materialId: number): Promise<{ material: ListeningMaterialDetail }> =>
    apiRequest(`/practice/listening/materials/${materialId}`),
  renameMaterial: (
    materialId: number,
    title: string,
  ): Promise<{ material: ListeningMaterialSummary }> =>
    apiRequest(`/practice/listening/materials/${materialId}`, send('PATCH', { title })),
  deleteMaterial: (materialId: number): Promise<void> =>
    apiRequest(`/practice/listening/materials/${materialId}`, { method: 'DELETE' }),
  rateSentence: (
    sentenceId: number,
    rating: ComprehensionRating,
  ): Promise<{ sentence: ListeningSentence }> =>
    apiRequest(`/practice/listening/sentences/${sentenceId}/rating`, send('PUT', { rating })),
  dictateSentence: (sentenceId: number, input: DictationInput): Promise<DictationResult> =>
    apiRequest(`/practice/listening/sentences/${sentenceId}/dictation`, send('PUT', input)),
  sentenceAudioUrl: (id: number, accent: DictionaryAccent): string =>
    apiUrl(`/practice/listening/sentences/${id}/audio${toQuery({ accent, v: 1 })}`),
  listSentenceErrors: (
    query: { page?: number; pageSize?: number } = {},
  ): Promise<PagedResult<SentenceErrorItem>> =>
    apiRequest(`/practice/listening/errors${toQuery(query)}`),
  removeSentenceErrors: (sentenceIds: number[]): Promise<{ removed: number }> =>
    apiRequest('/practice/listening/errors/remove', send('POST', { sentenceIds })),
  /**
   * `POST /practice/activity-sessions` of a listening run whose page is going away (reload,
   * closed tab): a `keepalive` request still reaches the server after the page is gone.
   */
  storeActivityOnUnload: (
    input: StartActivitySessionInput,
  ): Promise<{ session: PracticeSession }> =>
    apiRequest('/practice/activity-sessions', { ...send('POST', input), keepalive: true }),
};
