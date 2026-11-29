import type {
  VocabularyEntry,
  AudiobookManifest,
  AlignmentCandidate,
  DictionaryAccent,
  DictionaryEntry,
  LearningChapterData,
} from 'src/models/learning';

const API_BASE_URL = import.meta.env.VITE_LIBRARY_API_BASE_URL || '/api';

interface ApiErrorBody {
  error?: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
    throw new Error(body.error || `学习服务请求失败（${response.status}）`);
  }
  return (await response.json()) as T;
}

export const LearningApi = {
  getIeltsVocabulary: (): Promise<{ entries: VocabularyEntry[] }> => request('/vocabulary/ielts'),
  lookupDictionary: (word: string): Promise<DictionaryEntry | null> =>
    request<{ entry: DictionaryEntry | null }>(
      `/dictionary/lookup?word=${encodeURIComponent(word)}`,
    ).then((result) => result.entry),
  dictionaryAudioUrl: (entryId: number, accent: DictionaryAccent): string =>
    `${API_BASE_URL}/dictionary/entries/${entryId}/audio/${accent}`,
  /** `v` 是音源版本：换音源时加一，让浏览器不再用旧音源的长期缓存（v2 = 有道词典发音）。 */
  dictionaryPronunciationUrl: (word: string, accent: DictionaryAccent): string =>
    `${API_BASE_URL}/dictionary/pronunciation?word=${encodeURIComponent(word)}&accent=${accent}&v=2`,
  getChapter: (chapterId: string): Promise<LearningChapterData> =>
    request(`/learning/chapters/${encodeURIComponent(chapterId)}`),
  prepareChapter: (
    bookId: string,
    chapterId: string,
    alignments: AlignmentCandidate[] = [],
  ): Promise<void> =>
    request(`/learning/chapters/${encodeURIComponent(chapterId)}/prepare`, {
      method: 'POST',
      body: JSON.stringify({ bookId, alignments }),
    }),
  prepareAudiobook: (
    bookId: string,
    chapterId: string,
    voiceId: string,
    speed: number,
  ): Promise<AudiobookManifest> =>
    request(`/audiobook/chapters/${encodeURIComponent(chapterId)}/prepare`, {
      method: 'POST',
      body: JSON.stringify({ bookId, voiceId, speed }),
    }),
  getAudiobook: (chapterId: string, voiceId: string, speed: number): Promise<AudiobookManifest> =>
    request(
      `/audiobook/chapters/${encodeURIComponent(chapterId)}/manifest?voiceId=${encodeURIComponent(voiceId)}&speed=${speed}`,
    ),
};
