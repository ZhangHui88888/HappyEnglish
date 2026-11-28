/**
 * Pure rules of the listening session: which sentences a scope contains, where a run starts,
 * the name hints of a sentence and the numbers of the report.
 */
import type { ListeningMode, ListeningSentence } from 'src/models/practice-listening';
import { nameKey, sentenceTokens } from 'src/shared/sentence-diff';
import type { ListeningScope, SessionSentence } from './listening-types';

/** Dictated, and the last dictation was not perfect. */
export function isImperfect(sentence: ListeningSentence): boolean {
  return sentence.dictationAttempts > 0 && (sentence.dictationLast ?? 0) < 1;
}

/** Rated fuzzy or lost, or dictated imperfectly: worth practising again. */
function needsReview(sentence: ListeningSentence): boolean {
  return sentence.rating === 'fuzzy' || sentence.rating === 'lost' || isImperfect(sentence);
}

export function scopeSentences<T extends ListeningSentence>(
  sentences: T[],
  scope: ListeningScope,
): T[] {
  return scope === 'review' ? sentences.filter(needsReview) : sentences;
}

const isOpen: Record<'marking' | 'dictation', (sentence: ListeningSentence) => boolean> = {
  marking: (sentence) => sentence.rating === undefined,
  dictation: (sentence) => sentence.dictationAttempts === 0,
};

/**
 * Index the run starts at: the sentence with ordinal `from` when given; otherwise, in the
 * whole material, the first unrated (marking) or undictated (dictation) sentence; else the first.
 */
export function startIndex(
  sentences: readonly ListeningSentence[],
  mode: ListeningMode,
  scope: ListeningScope,
  from?: number,
): number {
  const requested = sentences.findIndex((sentence) => sentence.ordinal === from);
  if (requested >= 0) return requested;
  if (scope !== 'all' || mode === 'playback') return 0;
  return Math.max(sentences.findIndex(isOpen[mode]), 0);
}

/**
 * Names of the material that occur in `text`, as written there but without a possessive `'s`
 * ("Chen's" → "Chen"), in order of appearance and without repeats (the hint chips of sentence
 * dictation). Names in an older form (possessives, single letters) are cleaned up first.
 */
export function nameHints(text: string, names: readonly string[]): string[] {
  const wanted = new Set(names.map(nameKey).filter((name) => name.length > 1));
  const seen = new Set<string>();
  const hints: string[] = [];
  for (const token of sentenceTokens(text)) {
    const key = nameKey(token);
    if (!wanted.has(key) || seen.has(key)) continue;
    seen.add(key);
    hints.push(token.slice(0, key.length));
  }
  return hints;
}

/** For every sentence: whether it is the last one of its paragraph (where the source text goes). */
export function paragraphEnds(sentences: readonly SessionSentence[]): boolean[] {
  return sentences.map((sentence, index) => {
    const next = sentences[index + 1];
    return (
      !next ||
      next.paragraphKey !== sentence.paragraphKey ||
      next.materialId !== sentence.materialId
    );
  });
}

interface ListeningReportSummary {
  total: number;
  understood: number;
  fuzzy: number;
  lost: number;
  unrated: number;
  dictated: number;
  /** Mean of the last dictation accuracies (0–1); absent when nothing was dictated. */
  averageAccuracy?: number;
  /** Fuzzy, lost and imperfect sentences, in order. */
  review: SessionSentence[];
}

export function summarizeSentences(sentences: readonly SessionSentence[]): ListeningReportSummary {
  const dictated = sentences.filter((sentence) => sentence.dictationAttempts > 0);
  const accuracySum = dictated.reduce((sum, sentence) => sum + (sentence.dictationLast ?? 0), 0);
  const count = (rating: ListeningSentence['rating']): number =>
    sentences.filter((sentence) => sentence.rating === rating).length;
  return {
    total: sentences.length,
    understood: count('understood'),
    fuzzy: count('fuzzy'),
    lost: count('lost'),
    unrated: count(undefined),
    dictated: dictated.length,
    ...(dictated.length > 0 ? { averageAccuracy: accuracySum / dictated.length } : {}),
    review: sentences.filter(needsReview),
  };
}

/** A share 0–1 as a whole percentage. */
export function toPercent(share: number): number {
  return Math.round(share * 100);
}
