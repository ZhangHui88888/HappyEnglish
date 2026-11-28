import { createHash } from 'node:crypto';
import type { Paragraph } from '../src/models/novel';

export interface EnglishToken {
  text: string;
  normalized: string;
  start: number;
  end: number;
}

export interface NarrationSentence {
  id: string;
  paragraphId: string;
  translationId: string;
  ordinal: number;
  text: string;
  targetStart: number;
  targetEnd: number;
  segmentStart: number;
  segmentEnd: number;
}

export interface NarrationSegmentDraft {
  ordinal: number;
  text: string;
  sentences: NarrationSentence[];
}

export function normalizeEnglishWord(value: string): string {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase('en-US')
    .replace(/[’]/g, "'")
    .replace(/^[^a-z]+|[^a-z]+$/g, '');
}

export function dictionaryLookupCandidates(value: string): string[] {
  const normalized = normalizeEnglishWord(value);
  if (!normalized) return [];
  const candidates = [normalized];
  if (normalized.endsWith("'s")) candidates.push(normalized.slice(0, -2));
  if (normalized.endsWith("s'")) candidates.push(normalized.slice(0, -1));
  return [...new Set(candidates.filter(Boolean))];
}

export function tokenizeEnglish(text: string): EnglishToken[] {
  const tokens: EnglishToken[] = [];
  const pattern = /[A-Za-z]+(?:[’'-][A-Za-z]+)*/g;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    const token = match[0];
    const normalized = normalizeEnglishWord(token);
    if (!normalized) continue;
    tokens.push({ text: token, normalized, start, end: start + token.length });
  }
  return tokens;
}

export function splitEnglishSentences(text: string): Array<{
  text: string;
  start: number;
  end: number;
}> {
  const segments: Array<{ text: string; start: number; end: number }> = [];
  const Segmenter = Intl.Segmenter;
  if (Segmenter) {
    const segmenter = new Segmenter('en', { granularity: 'sentence' });
    for (const item of segmenter.segment(text)) {
      const raw = item.segment;
      const leading = raw.length - raw.trimStart().length;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const start = item.index + leading;
      segments.push({ text: trimmed, start, end: start + trimmed.length });
    }
    return segments;
  }

  const pattern = /[^.!?]+(?:[.!?]+["'’”)]*|$)/g;
  for (const match of text.matchAll(pattern)) {
    const raw = match[0];
    const leading = raw.length - raw.trimStart().length;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const start = (match.index ?? 0) + leading;
    segments.push({ text: trimmed, start, end: start + trimmed.length });
  }
  return segments;
}

export function selectedTranslation(paragraph: Paragraph): {
  id: string;
  text: string;
} | null {
  const translation = paragraph.translations?.find(
    (item) => item.id === paragraph.selectedTranslationId,
  );
  if (!translation?.translation.trim()) return null;
  return { id: translation.id, text: translation.translation };
}

export function translationSourceHash(paragraphs: Paragraph[]): string {
  const selected = paragraphs.map((paragraph) => {
    const translation = selectedTranslation(paragraph);
    return [paragraph.id, translation?.id ?? '', translation?.text ?? ''];
  });
  // Changing cue calculation must invalidate ready audio as well as changing text.
  // Otherwise an old segment would keep serving stale sentence timestamps.
  return createHash('sha256')
    .update(JSON.stringify({ audiobookCueVersion: 'word-alignment-v2', selected }))
    .digest('hex');
}

export function buildNarrationSegments(paragraphs: Paragraph[]): NarrationSegmentDraft[] {
  const allSentences: Array<Omit<NarrationSentence, 'segmentStart' | 'segmentEnd'>> = [];
  let sentenceOrdinal = 0;
  for (const paragraph of paragraphs) {
    const translation = selectedTranslation(paragraph);
    if (!translation) continue;
    for (const sentence of splitEnglishSentences(translation.text)) {
      allSentences.push({
        id: `${translation.id}:${sentenceOrdinal}`,
        paragraphId: paragraph.id,
        translationId: translation.id,
        ordinal: sentenceOrdinal++,
        text: sentence.text,
        targetStart: sentence.start,
        targetEnd: sentence.end,
      });
    }
  }

  const drafts: NarrationSegmentDraft[] = [];
  let current: NarrationSegmentDraft | undefined;
  for (const sentence of allSentences) {
    const wouldExceed =
      current &&
      (current.sentences.length >= 5 || current.text.length + sentence.text.length + 1 > 800);
    if (!current || wouldExceed) {
      current = { ordinal: drafts.length, text: '', sentences: [] };
      drafts.push(current);
    }
    const separator = current.text ? ' ' : '';
    const segmentStart = current.text.length + separator.length;
    current.text += `${separator}${sentence.text}`;
    current.sentences.push({
      ...sentence,
      segmentStart,
      segmentEnd: segmentStart + sentence.text.length,
    });
  }
  return drafts;
}
