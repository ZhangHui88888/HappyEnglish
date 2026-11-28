export type ListeningSource = 'chapter' | 'custom' | 'story';
export type ListeningMode = 'marking' | 'dictation' | 'playback';
export type ComprehensionRating = 'understood' | 'fuzzy' | 'lost';

export interface ListeningProgress {
  rated: number;
  understood: number;
  fuzzy: number;
  lost: number;
  dictated: number;
  averageAccuracy?: number;
}

export interface ListeningMaterialSummary {
  id: number;
  sourceType: ListeningSource;
  title: string;
  bookId?: string;
  chapterId?: string;
  bookTitle?: string;
  sentenceCount: number;
  wordCount: number;
  lastStudiedAt?: string;
  createdAt: string;
  progress: ListeningProgress;
}

export interface ListeningSentence {
  id: number;
  ordinal: number;
  textEn: string;
  textZh: string;
  paragraphKey?: string;
  rating?: ComprehensionRating;
  dictationAttempts: number;
  dictationBest?: number;
  dictationLast?: number;
  lastInput?: string;
  inErrorBook: boolean;
}

export interface ListeningMaterialDetail extends ListeningMaterialSummary {
  sentences: ListeningSentence[];
  /** Lower-cased name tokens of the material (shown as hints, not scored). */
  names: string[];
}

export interface ChapterImportResult {
  material: ListeningMaterialDetail;
  status: 'created' | 'reused' | 'replaced';
}

export interface ChapterCandidate {
  bookId: string;
  bookTitle: string;
  chapterId: string;
  chapterTitle: string;
  translatedParagraphs: number;
  materialId?: number;
}

export interface CandidateBook {
  bookId: string;
  bookTitle: string;
  translatedChapters: number;
}

export interface SentenceErrorItem extends ListeningSentence {
  materialId: number;
  materialTitle: string;
  dictatedAt?: string;
  dictatedDate?: string;
}

export type DiffStatus = 'match' | 'wrong' | 'missing' | 'extra' | 'given';

export interface DiffToken {
  /** The reference word for match / missing / given, the typed word for wrong / extra. */
  text: string;
  status: DiffStatus;
  /** For `wrong`: the reference word the typed word should have been. */
  expected?: string;
}

export interface SentenceDiff {
  tokens: DiffToken[];
  matched: number;
  total: number;
  accuracy: number;
}

export interface DictationInput {
  input: string;
  localDate: string;
  /** "Count it as right": store accuracy 1 regardless of the diff. */
  accept?: boolean;
}

export interface DictationResult {
  sentence: ListeningSentence;
  diff: SentenceDiff;
}
