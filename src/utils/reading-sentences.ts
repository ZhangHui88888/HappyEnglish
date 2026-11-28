export interface SentenceSegment {
  text: string;
  start: number;
  end: number;
}

export interface TextPart extends SentenceSegment {
  sentenceIndex: number | null;
}

/** Split text while keeping offsets so word cards and audio cues target the source paragraph. */
export const splitReadingSentences = (text: string, language: 'zh' | 'en'): SentenceSegment[] => {
  if (!text) return [];
  const boundary = language === 'zh' ? /[。！？!?；;…]+/g : /[.!?…]+/g;
  const segments: SentenceSegment[] = [];
  let cursor = 0;

  const addSegment = (start: number, end: number) => {
    const raw = text.slice(start, end);
    const leading = raw.search(/\S/);
    if (leading < 0) return;
    let trimmedEnd = end;
    while (trimmedEnd > start && /\s/.test(text[trimmedEnd - 1] ?? '')) trimmedEnd -= 1;
    const actualStart = start + leading;
    if (actualStart < trimmedEnd) {
      segments.push({
        text: text.slice(actualStart, trimmedEnd),
        start: actualStart,
        end: trimmedEnd,
      });
    }
  };

  for (const match of text.matchAll(boundary)) {
    let end = (match.index ?? 0) + match[0].length;
    // Keep closing quotation marks and brackets with the sentence.
    while (end < text.length && /["'”’」』）)\]]/.test(text[end] ?? '')) end += 1;
    addSegment(cursor, end);
    cursor = end;
  }
  addSegment(cursor, text.length);
  return segments;
};

export const splitReadingParts = (text: string, segments: SentenceSegment[]): TextPart[] => {
  if (!text) return [];
  if (!segments.length) return [{ text, start: 0, end: text.length, sentenceIndex: null }];
  const parts: TextPart[] = [];
  let cursor = 0;
  segments.forEach((segment, sentenceIndex) => {
    if (segment.start > cursor) {
      parts.push({
        text: text.slice(cursor, segment.start),
        start: cursor,
        end: segment.start,
        sentenceIndex: null,
      });
    }
    parts.push({ ...segment, sentenceIndex });
    cursor = segment.end;
  });
  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), start: cursor, end: text.length, sentenceIndex: null });
  }
  return parts;
};
