export type DictionaryAccent = 'en-GB' | 'en-US';
export interface VocabularyEntry {
  id: number;
  headword: string;
  definitionZh: string;
}
export type MediaStatus = 'pending' | 'processing' | 'ready' | 'failed';

export interface DictionaryAudio {
  accent: DictionaryAccent;
  voiceId: string;
  status: MediaStatus;
  audioUrl?: string;
  durationMs?: number;
  error?: string;
}

export interface DictionaryEntry {
  id: number;
  headword: string;
  matchedForm: string;
  phoneticUk?: string;
  phoneticUs?: string;
  definitionZh?: string;
  definitionEn?: string;
  partsOfSpeech: string[];
  tags: string[];
  isIelts: boolean;
  audio: DictionaryAudio[];
}

export interface WordAlignment {
  id: string;
  paragraphId: string;
  translationId: string;
  targetStart: number;
  targetEnd: number;
  targetText: string;
  sourceStart: number;
  sourceEnd: number;
  sourceText: string;
  confidence: number;
}

export interface AlignmentCandidate {
  paragraphId: string;
  targetStart: number;
  targetEnd: number;
  sourceStart: number;
  sourceEnd: number;
  confidence: number;
}

export interface SentenceCue {
  id: string;
  paragraphId: string;
  ordinal: number;
  text: string;
  targetStart: number;
  targetEnd: number;
  startMs: number;
  endMs: number;
}

export interface AudioSegment {
  id: string;
  ordinal: number;
  text: string;
  status: MediaStatus;
  audioUrl?: string;
  durationMs?: number;
  error?: string;
  cues: SentenceCue[];
}

export interface AudiobookManifest {
  bookId: string;
  chapterId: string;
  sourceHash: string;
  voiceId: string;
  speed: number;
  status: MediaStatus;
  segments: AudioSegment[];
}

export interface MediaJob {
  id: string;
  type: 'audiobook' | 'dictionary_audio' | 'learning';
  status: 'pending' | 'processing' | 'ready' | 'failed' | 'cancelled';
  attempts: number;
  error?: string;
}

export interface LearningChapterData {
  chapterId: string;
  alignments: WordAlignment[];
  vocabulary: ChapterVocabularyMarker[];
}

export interface ChapterVocabularyMarker {
  entryId: number;
  headword: string;
  forms: string[];
  isIelts: boolean;
}

export interface WordSelectionContext {
  paragraphId: string;
  word: string;
  targetStart: number;
  targetEnd: number;
  sentenceText: string;
  sourceText?: string;
}
