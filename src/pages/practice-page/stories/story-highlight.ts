import { findWordForm } from 'src/services/ai/tasks/practice-word-forms';
import { toWordKey } from 'src/shared/practice-words';

/** A piece of an English sentence; `mark` = a target word (or a regular inflection of it). */
export interface StorySegment {
  text: string;
  mark: boolean;
}

interface Span {
  start: number;
  end: number;
}

interface Target {
  word: string;
  /** Number of words in the target ("give up" = 2, "well-known" = 2). */
  size: number;
  /** Every form of a target starts with its first letter; a cheap filter before the real test. */
  initial: string;
}

const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;

function wordSpans(text: string): Span[] {
  return [...text.matchAll(WORD)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
  }));
}

function toTarget(word: string): Target {
  return { word, size: wordSpans(word).length, initial: toWordKey(word).charAt(0) };
}

/**
 * Runs of whole words that are a target or one of its regular inflections, decided by the
 * same rule that checks the generated story (`findWordForm`), so the marks match that check.
 */
function targetSpans(sentence: string, targets: readonly Target[]): Span[] {
  const words = wordSpans(sentence);
  const spans: Span[] = [];
  words.forEach((first, index) => {
    const initial = sentence.charAt(first.start).toLowerCase();
    for (const target of targets) {
      const last = words[index + target.size - 1];
      if (!last || target.size === 0 || target.initial !== initial) continue;
      const candidate = sentence.slice(first.start, last.end);
      if (findWordForm(candidate, target.word) === candidate) {
        spans.push({ start: first.start, end: last.end });
      }
    }
  });
  return spans;
}

/** Sorted spans with overlapping ones joined ("ice" inside "ice cream"). */
function mergeSpans(spans: readonly Span[]): Span[] {
  const sorted = [...spans].sort((left, right) => left.start - right.start);
  const merged: Span[] = [];
  for (const span of sorted) {
    const previous = merged[merged.length - 1];
    if (previous && span.start <= previous.end) {
      previous.end = Math.max(previous.end, span.end);
    } else {
      merged.push({ ...span });
    }
  }
  return merged;
}

/** `sentence` cut into plain and marked pieces; joined again they give the sentence back. */
export function highlightSegments(sentence: string, words: readonly string[]): StorySegment[] {
  const spans = mergeSpans(targetSpans(sentence, words.map(toTarget)));
  const segments: StorySegment[] = [];
  const plain = (start: number, end: number): void => {
    if (end > start) segments.push({ text: sentence.slice(start, end), mark: false });
  };
  let cursor = 0;
  for (const span of spans) {
    plain(cursor, span.start);
    segments.push({ text: sentence.slice(span.start, span.end), mark: true });
    cursor = span.end;
  }
  plain(cursor, sentence.length);
  return segments;
}
